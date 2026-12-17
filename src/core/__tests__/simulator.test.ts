import { describe, expect, it } from "vitest";
import {
  simulateGoal,
  simulateGoalWithHypotheticals,
  simulateMultiGoalUniform,
} from "../simulator";
import type { GradeVariable, Subject } from "../types";

const baseSubject: Subject = {
  id: "sub-1",
  semesterId: "sem-1",
  name: "Cálculo",
  workloadMode: "manual",
  totalHours: 60,
  hoursPerClass: 2,
  schedule: [],
  minAttendancePct: 75,
  passingGrade: 6,
  gradingMode: "guided_weighted",
  createdAt: "2026-08-01T00:00:00.000Z",
  updatedAt: "2026-08-01T00:00:00.000Z",
};

const makeVar = (
  name: string,
  score: number | null,
  weight = 1,
  maxGrade = 10,
): GradeVariable => ({
  id: `var-${name}`,
  subjectId: "sub-1",
  name,
  label: `Avaliação ${name}`,
  maxGrade,
  weight,
  score,
  sortOrder: 0,
});

describe("simulateGoal", () => {
  it("computes conservative ceil-to-0.01 required score for guided weighted mode", () => {
    // 0.4 * 4 + 0.6 * x >= 6.0 => x >= 4.4 / 0.6 = 7.3333... => 7.34
    const res = simulateGoal(baseSubject, [
      makeVar("P1", 4, 4, 10),
      makeVar("P2", null, 6, 10),
    ]);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.status).toBe("alcancavel");
      if (res.value.status === "alcancavel") {
        expect(res.value.variableName).toBe("P2");
        expect(res.value.requiredScore).toBe(7.34);
      }
    }
  });

  it("handles flat plateaus in max(P1, SUB) accurately across alcancavel, ja_aprovado and impossivel", () => {
    const formulaSub: Subject = {
      ...baseSubject,
      gradingMode: "formula",
      formula: "0.4 * max(P1, SUB) + 0.4 * P2 + 0.2 * avg(L1, L2)",
    };

    // P1=5, P2=4, L1=8, L2=8, SUB=null -> plateau [0, 5] gives 5.2; needs 0.4*SUB + 3.2 >= 6.0 => SUB = 7.00
    const reachable = simulateGoal(formulaSub, [
      makeVar("P1", 5),
      makeVar("P2", 4),
      makeVar("L1", 8),
      makeVar("L2", 8),
      makeVar("SUB", null),
    ]);
    expect(reachable.ok).toBe(true);
    if (reachable.ok) {
      expect(reachable.value.status).toBe("alcancavel");
      if (reachable.value.status === "alcancavel") {
        expect(reachable.value.requiredScore).toBe(7.0);
      }
    }

    // P1=5, P2=7, L1=8, L2=8, SUB=null -> at SUB=0 gives 6.4 >= 6.0 -> ja_aprovado
    const already = simulateGoal(formulaSub, [
      makeVar("P1", 5),
      makeVar("P2", 7),
      makeVar("L1", 8),
      makeVar("L2", 8),
      makeVar("SUB", null),
    ]);
    expect(already.ok).toBe(true);
    if (already.ok) {
      expect(already.value.status).toBe("ja_aprovado");
      if (already.value.status === "ja_aprovado") {
        expect(already.value.requiredScore).toBe(0);
        expect(already.value.scoreAtZero).toBeCloseTo(6.4, 6);
      }
    }

    // P1=5, P2=0, L1=0, L2=0, SUB=null -> max at SUB=10 is 4.0 < 6.0 -> impossivel
    const impossible = simulateGoal(formulaSub, [
      makeVar("P1", 5),
      makeVar("P2", 0),
      makeVar("L1", 0),
      makeVar("L2", 0),
      makeVar("SUB", null),
    ]);
    expect(impossible.ok).toBe(true);
    if (impossible.ok) {
      expect(impossible.value.status).toBe("impossivel");
      if (impossible.value.status === "impossivel") {
        expect(impossible.value.maxAchievableScore).toBeCloseTo(4.0, 6);
      }
    }
  });

  it("handles clamp saturation accurately", () => {
    const clamped: Subject = {
      ...baseSubject,
      gradingMode: "formula",
      formula: "clamp(0.5 * P1 + 0.5 * P2, 0, 5.5)",
    };
    const res = simulateGoal(clamped, [makeVar("P1", 10), makeVar("P2", null)]);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.status).toBe("impossivel");
      if (res.value.status === "impossivel") {
        expect(res.value.maxAchievableScore).toBeCloseTo(5.5, 6);
      }
    }
  });

  it("ignores unreferenced pending variables in formula mode", () => {
    const formulaSub: Subject = {
      ...baseSubject,
      gradingMode: "formula",
      formula: "0.5 * P1 + 0.5 * P2",
    };
    const res = simulateGoal(formulaSub, [
      makeVar("P1", 4),
      makeVar("P2", null),
      makeVar("EXTRA", null), // not used in formula
    ]);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.status).toBe("alcancavel");
      if (res.value.status === "alcancavel") {
        expect(res.value.variableName).toBe("P2");
        expect(res.value.requiredScore).toBe(8);
      }
    }
  });

  it("reports sem_pendentes and multiplas_pendentes cleanly", () => {
    const none = simulateGoal(baseSubject, [
      makeVar("P1", 7, 5),
      makeVar("P2", 8, 5),
    ]);
    expect(none.ok && none.value.status).toBe("sem_pendentes");

    const many = simulateGoal(baseSubject, [
      makeVar("P1", null, 5),
      makeVar("P2", null, 5),
    ]);
    expect(many.ok && many.value.status).toBe("multiplas_pendentes");
  });

  it("returns UNKNOWN_VARIABLE when formula references an unregistered variable instead of sem_pendentes", () => {
    const formulaSub: Subject = {
      ...baseSubject,
      gradingMode: "formula",
      formula: "0.5 * P1 + 0.5 * P2",
    };
    const res = simulateGoal(formulaSub, [makeVar("P1", 8)]);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe("UNKNOWN_VARIABLE");
    }
  });

  it("computes uniform equal-score threshold across multiple pending variables", () => {
    // 0.3 * P1(=4) + 0.35 * P2 + 0.35 * P3 >= 6.0 => 1.2 + 0.7 * x >= 6.0 => x >= 4.8 / 0.7 = 6.857... => 6.86
    const formulaSub: Subject = {
      ...baseSubject,
      gradingMode: "formula",
      formula: "0.3 * P1 + 0.35 * P2 + 0.35 * P3",
    };
    const res = simulateMultiGoalUniform(formulaSub, [
      makeVar("P1", 4),
      makeVar("P2", null),
      makeVar("P3", null),
    ]);
    expect(res.ok).toBe(true);
    if (res.ok && res.value.status === "alcancavel") {
      expect(res.value.requiredScore).toBe(6.86);
      expect(res.value.pendingVariables).toEqual(["P2", "P3"]);
    } else {
      throw new Error("Expected alcancavel uniform simulation");
    }

    // Impossible even when maxing all pending vars (maxGrade=5 each -> 1.2 + 3.5 = 4.7 < 6.0)
    const impossible = simulateMultiGoalUniform(formulaSub, [
      makeVar("P1", 4),
      makeVar("P2", null, 1, 5),
      makeVar("P3", null, 1, 5),
    ]);
    expect(impossible.ok).toBe(true);
    if (impossible.ok) {
      expect(impossible.value.status).toBe("impossivel");
    }
  });

  it("simulates a chosen target variable when fixing other pending variables hypothetically", () => {
    // 0.4 * P1(=4) + 0.3 * P2(hyp=8) + 0.3 * P3(target) >= 6.0 => 1.6 + 2.4 + 0.3*P3 >= 6.0 => P3 >= 6.67
    const formulaSub: Subject = {
      ...baseSubject,
      gradingMode: "formula",
      formula: "0.4 * P1 + 0.3 * P2 + 0.3 * P3",
    };
    const res = simulateGoalWithHypotheticals(
      formulaSub,
      [makeVar("P1", 4), makeVar("P2", null), makeVar("P3", null)],
      "P3",
      { P2: 8 },
    );
    expect(res.ok).toBe(true);
    if (res.ok && res.value.status === "alcancavel") {
      expect(res.value.variableName).toBe("P3");
      expect(res.value.requiredScore).toBe(6.67);
    } else {
      throw new Error("Expected alcancavel hypothetical simulation");
    }

    // Rejects out-of-range hypothetical score (> maxGrade)
    const invalidHyp = simulateGoalWithHypotheticals(
      formulaSub,
      [makeVar("P1", 4), makeVar("P2", null), makeVar("P3", null)],
      "P3",
      { P2: 12 },
    );
    expect(invalidHyp.ok).toBe(false);
    if (!invalidHyp.ok) {
      expect(invalidHyp.error.code).toBe("INVALID_GRADE_VALUE");
    }
  });
});
