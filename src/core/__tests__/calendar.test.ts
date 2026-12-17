import { describe, expect, it } from "vitest";
import {
  computeCalendarWorkload,
  computeEasterDate,
  getBrazilianNationalHolidays,
  getNationalHolidaysInRange,
  getWeekday,
  inspectAbsenceDate,
} from "../calendar";
import type { Semester, Subject } from "../types";

describe("calendar utilities", () => {
  it("computes Easter dates accurately via Meeus-Jones-Butcher", () => {
    expect(computeEasterDate(2026)).toBe("2026-04-05");
    expect(computeEasterDate(2027)).toBe("2027-03-28");
    expect(computeEasterDate(2028)).toBe("2028-04-16");
  });

  it("computes civil weekdays without timezone drift and handles leap day", () => {
    expect(getWeekday("2026-08-03")).toBe(1); // Monday
    expect(getWeekday("2026-09-07")).toBe(1); // Monday
    expect(getWeekday("2028-02-29")).toBe(2); // Tuesday (leap day)
  });

  it("lists fixed and movable Brazilian national holidays offline", () => {
    const holidays2026 = getBrazilianNationalHolidays(2026);
    const dates = holidays2026.map((h) => h.date);
    expect(dates).toContain("2026-01-01");
    expect(dates).toContain("2026-02-16"); // Segunda de Carnaval (Easter - 48d)
    expect(dates).toContain("2026-02-17"); // Terça de Carnaval (Easter - 47d)
    expect(dates).toContain("2026-04-03"); // Sexta-feira Santa (Easter - 2d)
    expect(dates).toContain("2026-06-04"); // Corpus Christi (Easter + 60d)
    expect(dates).toContain("2026-11-20"); // Consciência Negra
  });

  it("filters Brazilian national holidays within a semester range", () => {
    const inRange = getNationalHolidaysInRange("2026-08-03", "2026-12-05");
    expect(inRange.map((h) => h.date)).toEqual([
      "2026-09-07",
      "2026-10-12",
      "2026-11-02",
      "2026-11-15",
      "2026-11-20",
    ]);
    expect(inRange.every((h) => h.source === "national")).toBe(true);
  });

  it("computes calendar workload subtracting holidays and crossing leap year", () => {
    // 2 weeks: 2026-08-03 (Mon) to 2026-08-16 (Sun) -> 2 Mondays (2 classes each) + 2 Wednesdays (1 class each) = 6 classes
    // With 1 holiday on Monday 2026-08-10 -> removes 2 classes -> 4 classes (8h) across 3 days
    const res = computeCalendarWorkload(
      "2026-08-03",
      "2026-08-16",
      [
        { weekday: 1, classesCount: 2 },
        { weekday: 3, classesCount: 1 },
      ],
      [{ date: "2026-08-10", name: "Recesso local", source: "custom" }],
      2,
    );

    expect(res.scheduledDaysCount).toBe(3);
    expect(res.totalClasses).toBe(4);
    expect(res.totalHours).toBe(8);
    expect(res.skippedHolidayDates).toEqual(["2026-08-10"]);

    // Leap day 2028-02-29 is Tuesday (weekday 2)
    const leap = computeCalendarWorkload(
      "2028-02-28",
      "2028-03-01",
      [{ weekday: 2, classesCount: 1 }],
      [],
      2,
    );
    expect(leap.totalClasses).toBe(1);
    expect(leap.totalHours).toBe(2);
  });

  it("returns zero classes when all scheduled days are holidays", () => {
    const res = computeCalendarWorkload(
      "2026-09-07",
      "2026-09-07",
      [{ weekday: 1, classesCount: 2 }],
      [{ date: "2026-09-07", name: "Independência", source: "national" }],
      2,
    );
    expect(res.totalClasses).toBe(0);
    expect(res.totalHours).toBe(0);
  });

  it("inspects an absence date against schedule, holidays, and semester range", () => {
    const semester: Semester = {
      id: "sem-1",
      name: "2026/2",
      startDate: "2026-08-03",
      endDate: "2026-12-05",
      holidays: [{ date: "2026-09-07", name: "Independência", source: "national" }],
      isActive: true,
      createdAt: "2026-08-01T00:00:00.000Z",
      updatedAt: "2026-08-01T00:00:00.000Z",
    };
    const subject: Subject = {
      id: "sub-1",
      semesterId: "sem-1",
      name: "Cálculo",
      workloadMode: "calendar",
      totalHours: 60,
      hoursPerClass: 2,
      schedule: [
        { weekday: 1, classesCount: 2 },
        { weekday: 3, classesCount: 1 },
      ],
      minAttendancePct: 75,
      passingGrade: 6,
      gradingMode: "guided_arithmetic",
      createdAt: "2026-08-01T00:00:00.000Z",
      updatedAt: "2026-08-01T00:00:00.000Z",
    };

    const monday = inspectAbsenceDate("2026-08-10", semester, subject);
    expect(monday).toEqual({
      suggestedClasses: 2,
      isHoliday: false,
      isScheduledDay: true,
      isOutsideSemester: false,
    });

    const holiday = inspectAbsenceDate("2026-09-07", semester, subject);
    expect(holiday.isHoliday).toBe(true);
    expect(holiday.holidayName).toBe("Independência");

    const friday = inspectAbsenceDate("2026-08-14", semester, subject);
    expect(friday.isScheduledDay).toBe(false);
    expect(friday.suggestedClasses).toBe(1);

    const outside = inspectAbsenceDate("2026-07-20", semester, subject);
    expect(outside.isOutsideSemester).toBe(true);
  });
});
