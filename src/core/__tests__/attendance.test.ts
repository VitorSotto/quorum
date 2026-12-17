import { describe, expect, it } from "vitest";
import { calculateAttendance } from "../attendance";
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
});
