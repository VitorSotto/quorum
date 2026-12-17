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

  const maxAllowedHours = Math.floor(
    effectiveTotalHours * (1 - subject.minAttendancePct / 100) + EPSILON,
  );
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
