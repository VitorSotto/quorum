import { describe, expect, it } from "vitest";
import { calculateGrades } from "../grades";
import type { GradeVariable, Subject } from "../types";

const baseSubject: Subject = {
  id: "sub-1",
  semesterId: "sem-1",
  name: "Algoritmos",
  workloadMode: "manual",
  totalHours: 60,
  hoursPerClass: 2,
  schedule: [],
  minAttendancePct: 75,
  passingGrade: 6,
  gradingMode: "guided_arithmetic",
  createdAt: "2026-08-01T00:00:00.000Z",
  updatedAt: "2026-08-01T00:00:00.000Z",
};

const makeVar = (
  name: string,
  score: number | null,
  weight = 1,
  maxGrade = 10,
  sortOrder = 0,
): GradeVariable => ({
  id: `var-${name}`,
  subjectId: "sub-1",
  name,
  label: name,
  maxGrade,
  weight,
  score,
  sortOrder,
});

describe("calculateGrades", () => {
  it("computes guided arithmetic current, max potential, and partial launched average", () => {
    const res = calculateGrades(baseSubject, [
      makeVar("P1", 8, 1, 10, 0),
      makeVar("P2", null, 1, 10, 1),
    ]);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.currentScore).toBeCloseTo(4.0, 6);
      expect(res.value.maxPotentialScore).toBeCloseTo(9.0, 6);
      expect(res.value.partialLaunchedAvg).toBeCloseTo(8.0, 6);
      expect(res.value.launchedCount).toBe(1);
      expect(res.value.pendingCount).toBe(1);
      expect(res.value.status).toBe("em_andamento");
    }
  });

  it("computes guided weighted grades and rejects zero total weight", () => {
    const weighted: Subject = { ...baseSubject, gradingMode: "guided_weighted" };
    const res = calculateGrades(weighted, [
      makeVar("P1", 8, 4, 10, 0),
      makeVar("P2", null, 6, 10, 1),
    ]);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.currentScore).toBeCloseTo(3.2, 6);
      expect(res.value.maxPotentialScore).toBeCloseTo(9.2, 6);
      expect(res.value.partialLaunchedAvg).toBeCloseTo(8.0, 6);
      expect(res.value.status).toBe("em_andamento");
    }

    const zeroW = calculateGrades(weighted, [
      makeVar("P1", 8, 0, 10, 0),
      makeVar("P2", 6, 0, 10, 1),
    ]);
    expect(zeroW.ok).toBe(false);
    if (!zeroW.ok) expect(zeroW.error.code).toBe("ZERO_TOTAL_WEIGHT");
  });

  it("computes free formula grades with pending variables as 0 (current) and maxGrade (potential)", () => {
    const formulaSub: Subject = {
      ...baseSubject,
      gradingMode: "formula",
      formula: "0.4 * max(P1, SUB) + 0.4 * P2 + 0.2 * avg(L1, L2)",
    };
    const res = calculateGrades(formulaSub, [
      makeVar("P1", 5),
      makeVar("SUB", 8),
      makeVar("P2", null),
      makeVar("L1", 9),
      makeVar("L2", 7),
    ]);
    expect(res.ok).toBe(true);
    if (res.ok) {
      // current (P2=0): 0.4*8 + 0 + 0.2*8 = 4.8
      // max (P2=10): 0.4*8 + 4 + 0.2*8 = 8.8
      expect(res.value.currentScore).toBeCloseTo(4.8, 6);
      expect(res.value.maxPotentialScore).toBeCloseTo(8.8, 6);
      expect(res.value.partialLaunchedAvg).toBeNull();
      expect(res.value.launchedCount).toBe(4);
      expect(res.value.pendingCount).toBe(1);
      expect(res.value.status).toBe("em_andamento");
    }
  });

  it("determines aprovado and reprovado accurately including early guarantee and impossibility", () => {
    const passed = calculateGrades(baseSubject, [
      makeVar("P1", 6),
      makeVar("P2", 6),
    ]);
    expect(passed.ok && passed.value.status).toBe("aprovado");

    const failed = calculateGrades(baseSubject, [
      makeVar("P1", 4),
      makeVar("P2", 5),
    ]);
    expect(failed.ok && failed.value.status).toBe("reprovado");

    const impossibleEarly = calculateGrades(baseSubject, [
      makeVar("P1", 1),
      makeVar("P2", null),
    ]);
    expect(impossibleEarly.ok && impossibleEarly.value.status).toBe("reprovado");

    const guaranteedEarly = calculateGrades(
      { ...baseSubject, gradingMode: "formula", formula: "P1 + 0.2 * BONUS" },
      [makeVar("P1", 6.5), makeVar("BONUS", null)],
    );
    expect(guaranteedEarly.ok && guaranteedEarly.value.status).toBe("aprovado");
  });

  it("returns NO_GRADE_VARIABLES when guided mode has no variables", () => {
    const res = calculateGrades(baseSubject, []);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("NO_GRADE_VARIABLES");
  });
});
