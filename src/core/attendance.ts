import { computeCalendarWorkload } from "./calendar";
import {
  type Absence,
  type AttendanceStatus,
  EPSILON,
  type Result,
  type Semester,
  type Subject,
  err,
  ok,
} from "./types";
import { validateSubject } from "./validation";

export type AttendanceRulePreset =
  | "standard_60h"
  | "standard_30h"
  | "split_60h_2x2h"
  | "custom";

export interface AttendancePresetConfig {
  id: Exclude<AttendanceRulePreset, "custom">;
  label: string;
  shortDescription: string;
  totalHours: number;
  hoursPerClass: number;
  defaultClassesPerDay: number;
}

export const ATTENDANCE_RULE_PRESETS: Record<
  Exclude<AttendanceRulePreset, "custom">,
  AttendancePresetConfig
> = {
  standard_60h: {
    id: "standard_60h",
    label: "60h · Padrão (1 falta = 4h)",
    shortDescription:
      "1 aula/semana de 4h (2 blocos juntos). Em 16 semanas: máx. 4 faltas.",
    totalHours: 60,
    hoursPerClass: 4,
    defaultClassesPerDay: 1,
  },
  standard_30h: {
    id: "standard_30h",
    label: "30h · Padrão (1 falta = 2h)",
    shortDescription:
      "1 aula/semana de 2h. Em 16 semanas: máx. 4 faltas.",
    totalHours: 30,
    hoursPerClass: 2,
    defaultClassesPerDay: 1,
  },
  split_60h_2x2h: {
    id: "split_60h_2x2h",
    label: "60h · 2 chamadas/dia (1 falta = 2h)",
    shortDescription:
      "Professor divide o encontro de 4h em 2 chamadas de 2h cada (ou 2 dias de 2h).",
    totalHours: 60,
    hoursPerClass: 2,
    defaultClassesPerDay: 2,
  },
};

export function defaultHoursPerClassForWorkload(totalHours: number): number {
  if (Math.abs(totalHours - 30) <= EPSILON || Math.abs(totalHours - 32) <= EPSILON) {
    return 2;
  }
  return 4;
}

export function inferAttendancePreset(
  subject: Pick<Subject, "totalHours" | "hoursPerClass" | "schedule" | "workloadMode">,
): AttendanceRulePreset {
  const allSingle =
    subject.schedule.length === 0 ||
    subject.schedule.every((m) => m.classesCount === 1);
  const totalWeeklyClasses = subject.schedule.reduce(
    (sum, m) => sum + m.classesCount,
    0,
  );
  const totalWeeklyHours = totalWeeklyClasses * subject.hoursPerClass;

  if (
    Math.abs(subject.hoursPerClass - 4) <= EPSILON &&
    allSingle &&
    (subject.workloadMode === "calendar"
      ? Math.abs(totalWeeklyHours - 4) <= EPSILON || subject.schedule.length === 0
      : Math.abs(subject.totalHours - 60) <= EPSILON ||
        Math.abs(subject.totalHours - 64) <= EPSILON)
  ) {
    return "standard_60h";
  }

  if (
    Math.abs(subject.hoursPerClass - 2) <= EPSILON &&
    allSingle &&
    (subject.workloadMode === "calendar"
      ? Math.abs(totalWeeklyHours - 2) <= EPSILON || subject.schedule.length === 0
      : Math.abs(subject.totalHours - 30) <= EPSILON ||
        Math.abs(subject.totalHours - 32) <= EPSILON)
  ) {
    return "standard_30h";
  }

  if (
    Math.abs(subject.hoursPerClass - 2) <= EPSILON &&
    (subject.workloadMode === "calendar"
      ? Math.abs(totalWeeklyHours - 4) <= EPSILON &&
        subject.schedule.some((m) => m.classesCount === 2)
      : (Math.abs(subject.totalHours - 60) <= EPSILON ||
          Math.abs(subject.totalHours - 64) <= EPSILON) &&
        (subject.schedule.length === 0 ||
          subject.schedule.some((m) => m.classesCount === 2)))
  ) {
    return "split_60h_2x2h";
  }

  return "custom";
}

export interface AttendanceSummary {
  effectiveTotalClasses: number;
  effectiveTotalHours: number;
  scheduledDaysCount?: number;
  totalClassesMissed: number;
  totalHoursMissed: number;
  maxAllowedHours: number;
  maxAllowedClasses: number;
  remainingHours: number;
  remainingClasses: number;
  attendancePct: number;
  exceededTotalHours: boolean;
  status: AttendanceStatus;
}

export function calculateAttendance(
  subject: Subject,
  absences: Absence[],
  semester?: Semester,
): Result<AttendanceSummary> {
  const valid = validateSubject(subject, semester);
  if (!valid.ok) return valid;

  let effectiveTotalClasses: number;
  let effectiveTotalHours: number;
  let scheduledDaysCount: number | undefined;

  if (subject.workloadMode === "calendar") {
    if (!semester?.startDate || !semester?.endDate) {
      return err(
        "EMPTY_CALENDAR_WORKLOAD",
        "Configure início e fim do semestre para calcular a carga pelo calendário.",
      );
    }
    const workload = computeCalendarWorkload(
      semester.startDate,
      semester.endDate,
      subject.schedule,
      semester.holidays,
      subject.hoursPerClass,
    );
    if (workload.totalClasses <= 0 || workload.totalHours <= 0) {
      return err(
        "EMPTY_CALENDAR_WORKLOAD",
        "Nenhuma aula letiva encontrada no período configurado (verifique grade e feriados).",
      );
    }
    effectiveTotalClasses = workload.totalClasses;
    effectiveTotalHours = workload.totalHours;
    scheduledDaysCount = workload.scheduledDaysCount;
  } else {
    effectiveTotalHours = subject.totalHours;
    effectiveTotalClasses = Math.floor(
      (effectiveTotalHours + EPSILON) / subject.hoursPerClass,
    );
  }

  const totalClassesMissed = absences.reduce(
    (sum, item) => sum + item.classesMissed,
    0,
  );
  const totalHoursMissed = totalClassesMissed * subject.hoursPerClass;

  const maxAllowedHours =
    Math.round(
      effectiveTotalHours * (1 - subject.minAttendancePct / 100) * 100,
    ) / 100;
  const maxAllowedClasses = Math.floor(
    (maxAllowedHours + EPSILON) / subject.hoursPerClass,
  );

  const exceededTotalHours = totalHoursMissed > effectiveTotalHours + EPSILON;
  const isFailed = totalHoursMissed > maxAllowedHours + EPSILON;

  const remainingHours = isFailed
    ? 0
    : Math.max(0, maxAllowedHours - totalHoursMissed);
  const remainingClasses = isFailed
    ? 0
    : Math.floor((remainingHours + EPSILON) / subject.hoursPerClass);

  const attendancePct = exceededTotalHours
    ? 0
    : Math.max(
        0,
        ((effectiveTotalHours - totalHoursMissed) / effectiveTotalHours) * 100,
      );

  const warningThreshold = Math.max(1, Math.floor(maxAllowedClasses * 0.25));
  let status: AttendanceStatus;
  if (isFailed) {
    status = "reprovado";
  } else if (remainingClasses === 0 || remainingClasses <= warningThreshold) {
    status = "atencao";
  } else {
    status = "seguro";
  }

  return ok({
    effectiveTotalClasses,
    effectiveTotalHours,
    ...(scheduledDaysCount !== undefined ? { scheduledDaysCount } : {}),
    totalClassesMissed,
    totalHoursMissed,
    maxAllowedHours,
    maxAllowedClasses,
    remainingHours,
    remainingClasses,
    attendancePct,
    exceededTotalHours,
    status,
  });
}
