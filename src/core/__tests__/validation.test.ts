import { describe, expect, it } from "vitest";
import type { Absence, GradeVariable, Semester, Subject } from "../types";
import {
  isValidIsoDate,
  validateAbsence,
  validateGradeVariable,
  validateSemester,
  validateSubject,
} from "../validation";

const baseSemester: Semester = {
  id: "sem-1",
  name: "2026/2",
  startDate: "2026-08-03",
  endDate: "2026-12-05",
  holidays: [{ date: "2026-09-07", name: "Independência", source: "national" }],
  isActive: true,
  createdAt: "2026-08-01T10:00:00.000Z",
  updatedAt: "2026-08-01T10:00:00.000Z",
};

const baseSubject: Subject = {
  id: "sub-1",
  semesterId: "sem-1",
  name: "IA Generativa",
  code: "1004767",
  workloadMode: "manual",
  totalHours: 60,
  hoursPerClass: 2,
  schedule: [
    { weekday: 1, classesCount: 1 },
    { weekday: 3, classesCount: 1 },
  ],
  minAttendancePct: 75,
  passingGrade: 6,
  gradingMode: "guided_arithmetic",
  createdAt: "2026-08-01T10:00:00.000Z",
  updatedAt: "2026-08-01T10:00:00.000Z",
};

describe("isValidIsoDate", () => {
  it("accepts valid civil dates including leap day", () => {
    expect(isValidIsoDate("2026-08-03")).toBe(true);
    expect(isValidIsoDate("2028-02-29")).toBe(true);
  });

  it("rejects non-existent calendar dates and non-ISO formats", () => {
    expect(isValidIsoDate("2026-02-29")).toBe(false);
    expect(isValidIsoDate("2026-02-30")).toBe(false);
    expect(isValidIsoDate("2026-13-01")).toBe(false);
    expect(isValidIsoDate("03/08/2026")).toBe(false);
  });
});

describe("validateSemester", () => {
  it("accepts a valid semester with calendar and holidays", () => {
    const res = validateSemester(baseSemester);
    expect(res.ok).toBe(true);
  });

  it("rejects empty semester name", () => {
    const res = validateSemester({ ...baseSemester, name: "   " });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("INVALID_SEMESTER_NAME");
  });

  it("rejects half-configured semester date range", () => {
    const res = validateSemester({ ...baseSemester, endDate: undefined });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("INVALID_SEMESTER_DATES");
  });

  it("rejects endDate earlier than startDate", () => {
    const res = validateSemester({
      ...baseSemester,
      startDate: "2026-12-05",
      endDate: "2026-08-03",
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("INVALID_SEMESTER_DATES");
  });

  it("rejects duplicate or invalid holidays", () => {
    const dup = validateSemester({
      ...baseSemester,
      holidays: [
        { date: "2026-09-07", name: "Independência", source: "national" },
        { date: "2026-09-07", name: "Duplicado", source: "custom" },
      ],
    });
    expect(dup.ok).toBe(false);
    if (!dup.ok) expect(dup.error.code).toBe("INVALID_HOLIDAY");

    const bad = validateSemester({
      ...baseSemester,
      holidays: [{ date: "2026-02-30", name: "Inválido", source: "custom" }],
    });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error.code).toBe("INVALID_HOLIDAY");
  });
});

describe("validateSubject", () => {
  it("accepts valid manual and calendar subjects", () => {
    expect(validateSubject(baseSubject, baseSemester).ok).toBe(true);
    expect(
      validateSubject({ ...baseSubject, workloadMode: "calendar" }, baseSemester).ok,
    ).toBe(true);
  });

  it("rejects invalid manual workload bounds", () => {
    const zeroHours = validateSubject({ ...baseSubject, totalHours: 0 });
    expect(zeroHours.ok).toBe(false);
    if (!zeroHours.ok) expect(zeroHours.error.code).toBe("INVALID_WORKLOAD");

    const classBigger = validateSubject({
      ...baseSubject,
      totalHours: 4,
      hoursPerClass: 6,
    });
    expect(classBigger.ok).toBe(false);
    if (!classBigger.ok) expect(classBigger.error.code).toBe("INVALID_WORKLOAD");
  });

  it("rejects invalid attendance or passing grade bounds", () => {
    const badPct = validateSubject({ ...baseSubject, minAttendancePct: 110 });
    expect(badPct.ok).toBe(false);
    if (!badPct.ok) expect(badPct.error.code).toBe("INVALID_MIN_ATTENDANCE");

    const badGrade = validateSubject({ ...baseSubject, passingGrade: -1 });
    expect(badGrade.ok).toBe(false);
    if (!badGrade.ok) expect(badGrade.error.code).toBe("INVALID_PASSING_GRADE");
  });

  it("rejects duplicate weekday or invalid classesCount in schedule", () => {
    const dupDay = validateSubject({
      ...baseSubject,
      schedule: [
        { weekday: 1, classesCount: 1 },
        { weekday: 1, classesCount: 2 },
      ],
    });
    expect(dupDay.ok).toBe(false);
    if (!dupDay.ok) expect(dupDay.error.code).toBe("INVALID_SCHEDULE");

    const nonInt = validateSubject({
      ...baseSubject,
      schedule: [{ weekday: 2, classesCount: 1.5 }],
    });
    expect(nonInt.ok).toBe(false);
    if (!nonInt.ok) expect(nonInt.error.code).toBe("INVALID_SCHEDULE");
  });

  it("rejects calendar workload without semester dates or without schedule", () => {
    const noDates = validateSubject(
      { ...baseSubject, workloadMode: "calendar" },
      { ...baseSemester, startDate: undefined, endDate: undefined },
    );
    expect(noDates.ok).toBe(false);
    if (!noDates.ok) expect(noDates.error.code).toBe("EMPTY_CALENDAR_WORKLOAD");

    const noSchedule = validateSubject(
      { ...baseSubject, workloadMode: "calendar", schedule: [] },
      baseSemester,
    );
    expect(noSchedule.ok).toBe(false);
    if (!noSchedule.ok) expect(noSchedule.error.code).toBe("EMPTY_CALENDAR_WORKLOAD");

    const allHolidays = validateSubject(
      {
        ...baseSubject,
        workloadMode: "calendar",
        schedule: [{ weekday: 1, classesCount: 2 }],
      },
      {
        ...baseSemester,
        startDate: "2026-09-07",
        endDate: "2026-09-07",
        holidays: [{ date: "2026-09-07", name: "Independência", source: "national" }],
      },
    );
    expect(allHolidays.ok).toBe(false);
    if (!allHolidays.ok) {
      expect(allHolidays.error.code).toBe("EMPTY_CALENDAR_WORKLOAD");
    }
  });
});

describe("validateAbsence", () => {
  const validAbsence: Absence = {
    id: "abs-1",
    subjectId: "sub-1",
    date: "2026-08-10",
    classesMissed: 2,
    note: "Consulta médica",
    createdAt: "2026-08-10T12:00:00.000Z",
  };

  it("accepts a valid absence", () => {
    expect(validateAbsence(validAbsence).ok).toBe(true);
  });

  it("rejects zero, non-integer classesMissed or invalid date", () => {
    expect(validateAbsence({ ...validAbsence, classesMissed: 0 }).ok).toBe(false);
    expect(validateAbsence({ ...validAbsence, classesMissed: 1.5 }).ok).toBe(false);
    const badDate = validateAbsence({ ...validAbsence, date: "2026-02-29" });
    expect(badDate.ok).toBe(false);
    if (!badDate.ok) expect(badDate.error.code).toBe("INVALID_ABSENCE");
  });
});

describe("validateGradeVariable", () => {
  const p1: GradeVariable = {
    id: "var-1",
    subjectId: "sub-1",
    name: "P1",
    label: "Prova 1",
    maxGrade: 10,
    weight: 4,
    score: 7.5,
    sortOrder: 0,
  };

  it("accepts valid variable, null score, and updating same variable id", () => {
    expect(validateGradeVariable(p1, []).ok).toBe(true);
    expect(validateGradeVariable({ ...p1, score: null }, []).ok).toBe(true);
    expect(validateGradeVariable({ ...p1, score: 8 }, [p1]).ok).toBe(true);
  });

  it("rejects invalid syntax, reserved names, and case-insensitive duplicates", () => {
    const badName = validateGradeVariable({ ...p1, id: "var-2", name: "1P" }, []);
    expect(badName.ok).toBe(false);
    if (!badName.ok) expect(badName.error.code).toBe("INVALID_VARIABLE_NAME");

    const reserved = validateGradeVariable({ ...p1, id: "var-2", name: "MAX" }, []);
    expect(reserved.ok).toBe(false);
    if (!reserved.ok) expect(reserved.error.code).toBe("INVALID_VARIABLE_NAME");

    const proto = validateGradeVariable({ ...p1, id: "var-2", name: "__proto__" }, []);
    expect(proto.ok).toBe(false);
    if (!proto.ok) expect(proto.error.code).toBe("INVALID_VARIABLE_NAME");

    const dup = validateGradeVariable({ ...p1, id: "var-2", name: "p1" }, [p1]);
    expect(dup.ok).toBe(false);
    if (!dup.ok) expect(dup.error.code).toBe("DUPLICATE_VARIABLE");
  });

  it("rejects score out of [0, maxGrade] or non-positive maxGrade", () => {
    const over = validateGradeVariable({ ...p1, score: 11 }, []);
    expect(over.ok).toBe(false);
    if (!over.ok) expect(over.error.code).toBe("INVALID_GRADE_VALUE");

    const zeroMax = validateGradeVariable({ ...p1, maxGrade: 0, score: null }, []);
    expect(zeroMax.ok).toBe(false);
    if (!zeroMax.ok) expect(zeroMax.error.code).toBe("INVALID_GRADE_VALUE");
  });
});
