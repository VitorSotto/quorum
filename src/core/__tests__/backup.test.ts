import { describe, expect, it } from "vitest";
import { calculateAttendance } from "../attendance";
import { parseBackupJson, serializeBackup } from "../backup";
import { calculateGrades } from "../grades";
import { createDemoSeed } from "../seed";
import { simulateGoal } from "../simulator";
import {
  validateAbsence,
  validateGradeVariable,
  validateSemester,
  validateSubject,
} from "../validation";

describe("backup and demo seed", () => {
  it("produces a valid, realistic demo seed covering all attendance statuses, guided + formula modes, and goal simulation", () => {
    const seed = createDemoSeed();
    expect(seed.schemaVersion).toBe(1);
    expect(seed.app).toBe("quorum");
    expect(seed.data.semesters.length).toBeGreaterThanOrEqual(1);

    const semesterById = new Map(seed.data.semesters.map((s) => [s.id, s]));
    for (const sem of seed.data.semesters) {
      expect(validateSemester(sem).ok).toBe(true);
    }

    const attendanceStatuses = new Set<string>();
    let hasReachableFormulaSim = false;
    let hasGuidedSubject = false;

    for (const sub of seed.data.subjects) {
      const sem = semesterById.get(sub.semesterId);
      expect(sem).toBeDefined();
      expect(validateSubject(sub, sem).ok).toBe(true);

      const subAbsences = seed.data.absences.filter((a) => a.subjectId === sub.id);
      for (const abs of subAbsences) {
        expect(validateAbsence(abs).ok).toBe(true);
      }

      const att = calculateAttendance(sub, subAbsences, sem);
      expect(att.ok).toBe(true);
      if (att.ok) attendanceStatuses.add(att.value.status);

      const subVars = seed.data.gradeVariables.filter((v) => v.subjectId === sub.id);
      for (const v of subVars) {
        expect(validateGradeVariable(v, subVars).ok).toBe(true);
      }

      const grade = calculateGrades(sub, subVars);
      expect(grade.ok).toBe(true);

      if (sub.gradingMode !== "formula") hasGuidedSubject = true;
      if (sub.gradingMode === "formula") {
        const sim = simulateGoal(sub, subVars);
        if (sim.ok && sim.value.status === "alcancavel") {
          hasReachableFormulaSim = true;
        }
      }
    }

    expect(attendanceStatuses.has("seguro")).toBe(true);
    expect(attendanceStatuses.has("atencao")).toBe(true);
    expect(attendanceStatuses.has("reprovado")).toBe(true);
    expect(hasGuidedSubject).toBe(true);
    expect(hasReachableFormulaSim).toBe(true);
  });

  it("round-trips backup JSON cleanly", () => {
    const seed = createDemoSeed();
    const json = serializeBackup(seed.data, "2026-09-15T12:00:00.000Z");
    const parsed = parseBackupJson(json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.value.exportedAt).toBe("2026-09-15T12:00:00.000Z");
      expect(parsed.value.data).toEqual(seed.data);
    }
  });

  it("rejects malformed JSON, wrong schemaVersion, or wrong app identifier", () => {
    const badJson = parseBackupJson("{not valid json");
    expect(badJson.ok).toBe(false);
    if (!badJson.ok) expect(badJson.error.code).toBe("INVALID_BACKUP_SCHEMA");

    const seed = createDemoSeed();
    const wrongVersion = parseBackupJson(
      JSON.stringify({ ...seed, schemaVersion: 2 }),
    );
    expect(wrongVersion.ok).toBe(false);
    if (!wrongVersion.ok) {
      expect(wrongVersion.error.code).toBe("INVALID_BACKUP_SCHEMA");
    }

    const wrongApp = parseBackupJson(JSON.stringify({ ...seed, app: "other" }));
    expect(wrongApp.ok).toBe(false);
    if (!wrongApp.ok) expect(wrongApp.error.code).toBe("INVALID_BACKUP_SCHEMA");
  });

  it("rejects orphan foreign keys and invalid domain records inside backup JSON", () => {
    const seed = createDemoSeed();

    const orphanSubject = {
      ...seed,
      data: {
        ...seed.data,
        subjects: [{ ...seed.data.subjects[0], semesterId: "missing-sem" }],
      },
    };
    const r1 = parseBackupJson(JSON.stringify(orphanSubject));
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.error.code).toBe("INVALID_BACKUP_SCHEMA");

    const orphanAbsence = {
      ...seed,
      data: {
        ...seed.data,
        absences: [{ ...seed.data.absences[0], subjectId: "missing-sub" }],
      },
    };
    const r2 = parseBackupJson(JSON.stringify(orphanAbsence));
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.error.code).toBe("INVALID_BACKUP_SCHEMA");

    const invalidEntity = {
      ...seed,
      data: {
        ...seed.data,
        subjects: [{ ...seed.data.subjects[0], minAttendancePct: 150 }],
      },
    };
    const r3 = parseBackupJson(JSON.stringify(invalidEntity));
    expect(r3.ok).toBe(false);
    if (!r3.ok) expect(r3.error.code).toBe("INVALID_BACKUP_SCHEMA");
  });

  it("returns typed INVALID_BACKUP_SCHEMA instead of throwing on malformed nested arrays, invalid modes, non-integer sortOrder, or multiple active semesters", () => {
    const seed = createDemoSeed();

    const nullHoliday = {
      ...seed,
      data: {
        ...seed.data,
        semesters: [{ ...seed.data.semesters[0], holidays: [null] }],
      },
    };
    const rNullHoliday = parseBackupJson(JSON.stringify(nullHoliday));
    expect(rNullHoliday.ok).toBe(false);
    if (!rNullHoliday.ok) expect(rNullHoliday.error.code).toBe("INVALID_BACKUP_SCHEMA");

    const badHolidayName = {
      ...seed,
      data: {
        ...seed.data,
        semesters: [
          {
            ...seed.data.semesters[0],
            holidays: [{ date: "2026-09-07", name: 123, source: "custom" }],
          },
        ],
      },
    };
    expect(parseBackupJson(JSON.stringify(badHolidayName)).ok).toBe(false);

    const nullSchedule = {
      ...seed,
      data: {
        ...seed.data,
        subjects: [{ ...seed.data.subjects[0], schedule: [null] }],
      },
    };
    expect(parseBackupJson(JSON.stringify(nullSchedule)).ok).toBe(false);

    const badGradingMode = {
      ...seed,
      data: {
        ...seed.data,
        subjects: [{ ...seed.data.subjects[0], gradingMode: "hacked" }],
      },
    };
    expect(parseBackupJson(JSON.stringify(badGradingMode)).ok).toBe(false);

    const badCalendarTotalHours = {
      ...seed,
      data: {
        ...seed.data,
        subjects: [{ ...seed.data.subjects[0], totalHours: "60" }],
      },
    };
    expect(parseBackupJson(JSON.stringify(badCalendarTotalHours)).ok).toBe(false);

    const floatSortOrder = {
      ...seed,
      data: {
        ...seed.data,
        gradeVariables: [{ ...seed.data.gradeVariables[0], sortOrder: 1.5 }],
      },
    };
    expect(parseBackupJson(JSON.stringify(floatSortOrder)).ok).toBe(false);

    const twoActive = {
      ...seed,
      data: {
        ...seed.data,
        semesters: [
          seed.data.semesters[0],
          { ...seed.data.semesters[0], id: "sem-second", name: "2027/1", isActive: true },
        ],
      },
    };
    expect(parseBackupJson(JSON.stringify(twoActive)).ok).toBe(false);
  });
});
