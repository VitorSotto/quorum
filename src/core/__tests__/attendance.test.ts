import { describe, expect, it } from "vitest";
import {
  ATTENDANCE_RULE_PRESETS,
  calculateAttendance,
  defaultHoursPerClassForWorkload,
  inferAttendancePreset,
} from "../attendance";
import { createDemoSeed } from "../seed";
import type { Absence, Semester, Subject } from "../types";

const makeAbsence = (id: string, classesMissed: number): Absence => ({
  id,
  subjectId: "sub-1",
  date: "2026-08-10",
  classesMissed,
  createdAt: "2026-08-10T00:00:00.000Z",
});

const manual60h: Subject = {
  id: "sub-1",
  semesterId: "sem-1",
  name: "IA Generativa",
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

describe("calculateAttendance", () => {
  it("evaluates 60h / 2h-per-class / 75% across seguro, atencao and reprovado boundaries", () => {
    const r0 = calculateAttendance(manual60h, []);
    expect(r0.ok).toBe(true);
    if (r0.ok) {
      expect(r0.value.maxAllowedHours).toBe(15);
      expect(r0.value.maxAllowedClasses).toBe(7);
      expect(r0.value.remainingClasses).toBe(7);
      expect(r0.value.attendancePct).toBe(100);
      expect(r0.value.status).toBe("seguro");
    }

    // 6 classes missed = 12h -> 80%, 1 class remaining -> atencao (<= 25% of 7 = 1)
    const r6 = calculateAttendance(manual60h, [makeAbsence("a1", 6)]);
    expect(r6.ok).toBe(true);
    if (r6.ok) {
      expect(r6.value.totalHoursMissed).toBe(12);
      expect(r6.value.remainingHours).toBe(3);
      expect(r6.value.remainingClasses).toBe(1);
      expect(r6.value.attendancePct).toBeCloseTo(80, 2);
      expect(r6.value.status).toBe("atencao");
    }

    // 7 classes missed = 14h -> 76.67%, 1h left, 0 whole 2h classes remaining -> atencao
    const r7 = calculateAttendance(manual60h, [makeAbsence("a1", 7)]);
    expect(r7.ok).toBe(true);
    if (r7.ok) {
      expect(r7.value.remainingHours).toBe(1);
      expect(r7.value.remainingClasses).toBe(0);
      expect(r7.value.attendancePct).toBeCloseTo(76.67, 2);
      expect(r7.value.status).toBe("atencao");
    }

    // 8 classes missed = 16h -> 73.33% < 75% -> reprovado
    const r8 = calculateAttendance(manual60h, [makeAbsence("a1", 8)]);
    expect(r8.ok).toBe(true);
    if (r8.ok) {
      expect(r8.value.remainingHours).toBe(0);
      expect(r8.value.remainingClasses).toBe(0);
      expect(r8.value.attendancePct).toBeCloseTo(73.33, 2);
      expect(r8.value.status).toBe("reprovado");
    }
  });

  it("evaluates 64h / 4h-per-day / 75% (exact 4 full days allowed)", () => {
    const sub64: Subject = { ...manual60h, totalHours: 64, hoursPerClass: 4 };
    const r4 = calculateAttendance(sub64, [makeAbsence("a1", 4)]);
    expect(r4.ok).toBe(true);
    if (r4.ok) {
      expect(r4.value.maxAllowedHours).toBe(16);
      expect(r4.value.maxAllowedClasses).toBe(4);
      expect(r4.value.attendancePct).toBe(75);
      expect(r4.value.remainingClasses).toBe(0);
      expect(r4.value.status).toBe("atencao");
    }

    const r5 = calculateAttendance(sub64, [makeAbsence("a1", 5)]);
    expect(r5.ok).toBe(true);
    if (r5.ok) {
      expect(r5.value.status).toBe("reprovado");
    }
  });

  it("derives workload from semester calendar subtracting holidays", () => {
    const semester: Semester = {
      id: "sem-1",
      name: "2026/2",
      startDate: "2026-08-03",
      endDate: "2026-08-30", // 4 weeks
      holidays: [{ date: "2026-08-10", name: "Feriado", source: "custom" }],
      isActive: true,
      createdAt: "2026-08-01T00:00:00.000Z",
      updatedAt: "2026-08-01T00:00:00.000Z",
    };
    // 4 Mondays * 2 classes - 1 holiday Monday (2 classes) = 6 classes = 12h
    // 75% -> maxAllowedHours = 3h -> maxAllowedClasses = 1 class (2h)
    const calSub: Subject = {
      ...manual60h,
      workloadMode: "calendar",
      schedule: [{ weekday: 1, classesCount: 2 }],
    };

    const res = calculateAttendance(calSub, [makeAbsence("a1", 1)], semester);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.effectiveTotalClasses).toBe(6);
      expect(res.value.effectiveTotalHours).toBe(12);
      expect(res.value.scheduledDaysCount).toBe(3);
      expect(res.value.maxAllowedHours).toBe(3);
      expect(res.value.maxAllowedClasses).toBe(1);
      expect(res.value.remainingClasses).toBe(0);
      expect(res.value.status).toBe("atencao");
    }
  });

  it("returns EMPTY_CALENDAR_WORKLOAD when calendar yields zero classes", () => {
    const semester: Semester = {
      id: "sem-1",
      name: "2026/2",
      startDate: "2026-09-07",
      endDate: "2026-09-07",
      holidays: [{ date: "2026-09-07", name: "Independência", source: "national" }],
      isActive: true,
      createdAt: "2026-08-01T00:00:00.000Z",
      updatedAt: "2026-08-01T00:00:00.000Z",
    };
    const calSub: Subject = {
      ...manual60h,
      workloadMode: "calendar",
      schedule: [{ weekday: 1, classesCount: 1 }],
    };
    const res = calculateAttendance(calSub, [], semester);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("EMPTY_CALENDAR_WORKLOAD");
  });

  it("clamps attendancePct to 0 and flags exceededTotalHours when absences exceed workload", () => {
    const res = calculateAttendance(manual60h, [makeAbsence("a1", 35)]); // 70h > 60h
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.attendancePct).toBe(0);
      expect(res.value.remainingHours).toBe(0);
      expect(res.value.remainingClasses).toBe(0);
      expect(res.value.exceededTotalHours).toBe(true);
      expect(res.value.status).toBe("reprovado");
    }
  });

  it("evaluates 60h standard (1 class/week of 4h across 16 weeks -> exact max 4 absences)", () => {
    const semester16w: Semester = {
      id: "sem-16w",
      name: "2026/2",
      startDate: "2026-08-03",
      endDate: "2026-11-22", // 16 exact weeks
      holidays: [],
      isActive: true,
      createdAt: "2026-08-01T00:00:00.000Z",
      updatedAt: "2026-08-01T00:00:00.000Z",
    };
    const sub60Standard: Subject = {
      ...manual60h,
      workloadMode: "calendar",
      totalHours: 60,
      hoursPerClass: 4,
      schedule: [{ weekday: 2, classesCount: 1 }], // 16 Tuesdays * 1 class of 4h = 64h
    };

    const r0 = calculateAttendance(sub60Standard, [], semester16w);
    expect(r0.ok).toBe(true);
    if (r0.ok) {
      expect(r0.value.effectiveTotalClasses).toBe(16);
      expect(r0.value.effectiveTotalHours).toBe(64);
      expect(r0.value.maxAllowedHours).toBe(16);
      expect(r0.value.maxAllowedClasses).toBe(4);
      expect(r0.value.remainingClasses).toBe(4);
      expect(r0.value.status).toBe("seguro");
    }

    const r4 = calculateAttendance(sub60Standard, [makeAbsence("a4", 4)], semester16w);
    expect(r4.ok).toBe(true);
    if (r4.ok) {
      expect(r4.value.attendancePct).toBe(75);
      expect(r4.value.remainingClasses).toBe(0);
      expect(r4.value.status).toBe("atencao");
    }

    const r5 = calculateAttendance(sub60Standard, [makeAbsence("a5", 5)], semester16w);
    expect(r5.ok).toBe(true);
    if (r5.ok) {
      expect(r5.value.status).toBe("reprovado");
    }
  });

  it("evaluates 30h standard (1 class/week of 2h across 16 weeks -> exact max 4 absences) and 30h manual exact 7.5h allowance", () => {
    const semester16w: Semester = {
      id: "sem-16w",
      name: "2026/2",
      startDate: "2026-08-03",
      endDate: "2026-11-22", // 16 exact weeks
      holidays: [],
      isActive: true,
      createdAt: "2026-08-01T00:00:00.000Z",
      updatedAt: "2026-08-01T00:00:00.000Z",
    };
    const sub30Standard: Subject = {
      ...manual60h,
      workloadMode: "calendar",
      totalHours: 30,
      hoursPerClass: 2,
      schedule: [{ weekday: 5, classesCount: 1 }], // 16 Fridays * 2h = 32h
    };
    const rCal = calculateAttendance(sub30Standard, [makeAbsence("a4", 4)], semester16w);
    expect(rCal.ok).toBe(true);
    if (rCal.ok) {
      expect(rCal.value.effectiveTotalClasses).toBe(16);
      expect(rCal.value.effectiveTotalHours).toBe(32);
      expect(rCal.value.maxAllowedHours).toBe(8);
      expect(rCal.value.maxAllowedClasses).toBe(4);
      expect(rCal.value.attendancePct).toBe(75);
      expect(rCal.value.status).toBe("atencao");
    }

    // 30h manual with 1.5h custom class allows exact 7.5h = 5 classes
    const sub30Manual15: Subject = {
      ...manual60h,
      workloadMode: "manual",
      totalHours: 30,
      hoursPerClass: 1.5,
    };
    const rMan = calculateAttendance(sub30Manual15, [], semester16w);
    expect(rMan.ok).toBe(true);
    if (rMan.ok) {
      expect(rMan.value.maxAllowedHours).toBe(7.5);
      expect(rMan.value.maxAllowedClasses).toBe(5);
    }
  });

  it("provides default hours per class and infers attendance rule presets cleanly", () => {
    expect(defaultHoursPerClassForWorkload(60)).toBe(4);
    expect(defaultHoursPerClassForWorkload(30)).toBe(2);
    expect(ATTENDANCE_RULE_PRESETS.standard_60h.hoursPerClass).toBe(4);
    expect(ATTENDANCE_RULE_PRESETS.standard_30h.hoursPerClass).toBe(2);
    expect(ATTENDANCE_RULE_PRESETS.split_60h_2x2h.defaultClassesPerDay).toBe(2);

    expect(
      inferAttendancePreset({
        workloadMode: "calendar",
        totalHours: 60,
        hoursPerClass: 4,
        schedule: [{ weekday: 2, classesCount: 1 }],
      }),
    ).toBe("standard_60h");

    expect(
      inferAttendancePreset({
        workloadMode: "calendar",
        totalHours: 30,
        hoursPerClass: 2,
        schedule: [{ weekday: 5, classesCount: 1 }],
      }),
    ).toBe("standard_30h");

    expect(
      inferAttendancePreset({
        workloadMode: "calendar",
        totalHours: 60,
        hoursPerClass: 2,
        schedule: [{ weekday: 4, classesCount: 2 }],
      }),
    ).toBe("split_60h_2x2h");

    expect(
      inferAttendancePreset({
        workloadMode: "calendar",
        totalHours: 60,
        hoursPerClass: 3,
        schedule: [{ weekday: 1, classesCount: 1 }],
      }),
    ).toBe("custom");
  });

  it("demo seed configures every subject with 4h/class and 1 class/week while covering all statuses", () => {
    const seed = createDemoSeed();
    const sem = seed.data.semesters[0];
    const byId = new Map(seed.data.subjects.map((s) => [s.id, s]));
    const absFor = (id: string) => seed.data.absences.filter((a) => a.subjectId === id);

    for (const sub of seed.data.subjects) {
      expect(sub.hoursPerClass).toBe(4);
      expect(sub.schedule).toHaveLength(1);
      expect(sub.schedule[0].classesCount).toBe(1);
    }

    const ia = calculateAttendance(byId.get("demo-sub-ia")!, absFor("demo-sub-ia"), sem);
    expect(ia.ok).toBe(true);
    if (ia.ok) {
      expect(ia.value.effectiveTotalClasses).toBe(16);
      expect(ia.value.maxAllowedClasses).toBe(4);
      expect(ia.value.status).toBe("seguro");
    }

    const so = calculateAttendance(byId.get("demo-sub-so")!, absFor("demo-sub-so"), sem);
    expect(so.ok).toBe(true);
    if (so.ok) {
      expect(so.value.maxAllowedClasses).toBe(4);
      expect(so.value.remainingClasses).toBe(1);
      expect(so.value.status).toBe("atencao");
    }

    const calc = calculateAttendance(byId.get("demo-sub-calc")!, absFor("demo-sub-calc"), sem);
    expect(calc.ok).toBe(true);
    if (calc.ok) {
      expect(calc.value.maxAllowedClasses).toBe(4);
      expect(calc.value.status).toBe("reprovado");
    }

    const ihc = calculateAttendance(byId.get("demo-sub-ihc")!, absFor("demo-sub-ihc"), sem);
    expect(ihc.ok).toBe(true);
    if (ihc.ok) {
      expect(ihc.value.effectiveTotalClasses).toBe(16);
      expect(ihc.value.effectiveTotalHours).toBe(64);
      expect(ihc.value.maxAllowedClasses).toBe(4);
      expect(ihc.value.status).toBe("seguro");
    }
  });
});
