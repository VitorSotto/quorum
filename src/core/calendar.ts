import type {
  ClassMeeting,
  Holiday,
  Semester,
  Subject,
  Weekday,
} from "./types";

const MS_PER_DAY = 86_400_000;

export interface CivilDate {
  year: number;
  month: number;
  day: number;
}

export function parseCivilDate(iso: string): CivilDate {
  const [y, m, d] = iso.split("-").map(Number);
  return { year: y, month: m, day: d };
}

export function formatCivilDate(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, "0");
  const m = String(month).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function toUtcMs(iso: string): number {
  const { year, month, day } = parseCivilDate(iso);
  return Date.UTC(year, month - 1, day);
}

function fromUtcMs(ms: number): string {
  const dt = new Date(ms);
  return formatCivilDate(
    dt.getUTCFullYear(),
    dt.getUTCMonth() + 1,
    dt.getUTCDate(),
  );
}

function addDays(iso: string, deltaDays: number): string {
  return fromUtcMs(toUtcMs(iso) + deltaDays * MS_PER_DAY);
}

export function getWeekday(iso: string): Weekday {
  return new Date(toUtcMs(iso)).getUTCDay() as Weekday;
}

/**
 * Anonymous Gregorian algorithm (Meeus-Jones-Butcher) for Easter Sunday.
 */
export function computeEasterDate(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return formatCivilDate(year, month, day);
}

export function getBrazilianNationalHolidays(year: number): Holiday[] {
  const easter = computeEasterDate(year);
  const holidays: Holiday[] = [
    { date: formatCivilDate(year, 1, 1), name: "Confraternização Universal", source: "national" },
    { date: addDays(easter, -48), name: "Carnaval (Segunda-feira)", source: "national" },
    { date: addDays(easter, -47), name: "Carnaval (Terça-feira)", source: "national" },
    { date: addDays(easter, -2), name: "Sexta-feira Santa", source: "national" },
    { date: formatCivilDate(year, 4, 21), name: "Tiradentes", source: "national" },
    { date: formatCivilDate(year, 5, 1), name: "Dia do Trabalho", source: "national" },
    { date: addDays(easter, 60), name: "Corpus Christi", source: "national" },
    { date: formatCivilDate(year, 9, 7), name: "Independência do Brasil", source: "national" },
    { date: formatCivilDate(year, 10, 12), name: "Nossa Senhora Aparecida", source: "national" },
    { date: formatCivilDate(year, 11, 2), name: "Finados", source: "national" },
    { date: formatCivilDate(year, 11, 15), name: "Proclamação da República", source: "national" },
    { date: formatCivilDate(year, 11, 20), name: "Dia da Consciência Negra", source: "national" },
    { date: formatCivilDate(year, 12, 25), name: "Natal", source: "national" },
  ];

  // Deduplicate by date (e.g., if a movable holiday coincides with Tiradentes) and sort
  const byDate = new Map<string, Holiday>();
  for (const h of holidays) {
    if (!byDate.has(h.date)) {
      byDate.set(h.date, h);
    }
  }
  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export function getNationalHolidaysInRange(
  startDate: string,
  endDate: string,
): Holiday[] {
  if (endDate < startDate) return [];
  const startYear = parseCivilDate(startDate).year;
  const endYear = parseCivilDate(endDate).year;
  const result: Holiday[] = [];
  for (let year = startYear; year <= endYear; year++) {
    for (const holiday of getBrazilianNationalHolidays(year)) {
      if (holiday.date >= startDate && holiday.date <= endDate) {
        result.push(holiday);
      }
    }
  }
  return result.sort((a, b) => a.date.localeCompare(b.date));
}

export interface CalendarWorkload {
  scheduledDaysCount: number;
  totalClasses: number;
  totalHours: number;
  skippedHolidayDates: string[];
}

export function computeCalendarWorkload(
  startDate: string,
  endDate: string,
  schedule: ClassMeeting[],
  holidays: Holiday[],
  hoursPerClass: number,
): CalendarWorkload {
  const byWeekday = new Map<Weekday, number>();
  for (const meeting of schedule) {
    byWeekday.set(meeting.weekday, meeting.classesCount);
  }

  const holidayDates = new Set(holidays.map((h) => h.date));
  const skippedHolidayDates: string[] = [];
  let scheduledDaysCount = 0;
  let totalClasses = 0;

  const startMs = toUtcMs(startDate);
  const endMs = toUtcMs(endDate);

  for (let cur = startMs; cur <= endMs; cur += MS_PER_DAY) {
    const dt = new Date(cur);
    const weekday = dt.getUTCDay() as Weekday;
    const classesCount = byWeekday.get(weekday);
    if (classesCount === undefined) continue;

    const iso = formatCivilDate(
      dt.getUTCFullYear(),
      dt.getUTCMonth() + 1,
      dt.getUTCDate(),
    );

    if (holidayDates.has(iso)) {
      skippedHolidayDates.push(iso);
      continue;
    }

    scheduledDaysCount += 1;
    totalClasses += classesCount;
  }

  return {
    scheduledDaysCount,
    totalClasses,
    totalHours: totalClasses * hoursPerClass,
    skippedHolidayDates,
  };
}

export interface AbsenceDateInspection {
  suggestedClasses: number;
  isHoliday: boolean;
  holidayName?: string;
  isScheduledDay: boolean;
  isOutsideSemester: boolean;
}

export function inspectAbsenceDate(
  date: string,
  semester: Semester,
  subject: Subject,
): AbsenceDateInspection {
  const weekday = getWeekday(date);
  const meeting = subject.schedule.find((m) => m.weekday === weekday);
  const holiday = semester.holidays.find((h) => h.date === date);
  const isOutsideSemester = Boolean(
    semester.startDate &&
      semester.endDate &&
      (date < semester.startDate || date > semester.endDate),
  );

  return {
    suggestedClasses: meeting ? meeting.classesCount : 1,
    isHoliday: Boolean(holiday),
    ...(holiday ? { holidayName: holiday.name } : {}),
    isScheduledDay: Boolean(meeting),
    isOutsideSemester,
  };
}
