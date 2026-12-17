import { computeCalendarWorkload } from "./calendar";
import {
  type Absence,
  type GradeVariable,
  RESERVED_IDENTIFIERS,
  type Result,
  type Semester,
  type Subject,
  err,
  ok,
} from "./types";

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const IDENTIFIER_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
const RESERVED_SET = new Set<string>([
  ...RESERVED_IDENTIFIERS,
  "__proto__",
  "constructor",
  "prototype",
]);
const VALID_GRADING_MODES = new Set<string>([
  "guided_arithmetic",
  "guided_weighted",
  "formula",
]);

export function isValidIsoDate(value: string): boolean {
  const match = ISO_DATE_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export function validateSemester(semester: Semester): Result<Semester> {
  if (!semester.name || !semester.name.trim()) {
    return err("INVALID_SEMESTER_NAME", "Nome do semestre é obrigatório.", {
      field: "name",
    });
  }

  const hasStart = semester.startDate !== undefined && semester.startDate !== "";
  const hasEnd = semester.endDate !== undefined && semester.endDate !== "";
  if (hasStart !== hasEnd) {
    return err(
      "INVALID_SEMESTER_DATES",
      "Informe tanto a data de início quanto a data de fim do semestre.",
      { field: "startDate" },
    );
  }

  if (hasStart && hasEnd) {
    if (!isValidIsoDate(semester.startDate!) || !isValidIsoDate(semester.endDate!)) {
      return err(
        "INVALID_SEMESTER_DATES",
        "Datas do semestre devem estar no formato válido YYYY-MM-DD.",
        { field: "startDate" },
      );
    }
    if (semester.endDate! < semester.startDate!) {
      return err(
        "INVALID_SEMESTER_DATES",
        "Data final do semestre não pode ser anterior à data inicial.",
        { field: "endDate" },
      );
    }
  }

  const seenDates = new Set<string>();
  for (const holiday of semester.holidays) {
    if (!holiday || typeof holiday !== "object" || typeof holiday.date !== "string") {
      return err("INVALID_HOLIDAY", "Registro de feriado inválido.", {
        field: "holidays",
      });
    }
    if (!isValidIsoDate(holiday.date)) {
      return err(
        "INVALID_HOLIDAY",
        `Data de feriado inválida: "${holiday.date}".`,
        { field: "holidays" },
      );
    }
    if (typeof holiday.name !== "string" || !holiday.name.trim()) {
      return err("INVALID_HOLIDAY", "Nome do feriado é obrigatório.", {
        field: "holidays",
      });
    }
    if (holiday.source !== "national" && holiday.source !== "custom") {
      return err("INVALID_HOLIDAY", "Origem do feriado inválida.", {
        field: "holidays",
      });
    }
    if (seenDates.has(holiday.date)) {
      return err(
        "INVALID_HOLIDAY",
        `Feriado duplicado na data ${holiday.date}.`,
        { field: "holidays" },
      );
    }
    seenDates.add(holiday.date);
  }

  return ok(semester);
}

export function validateSubject(
  subject: Subject,
  semester?: Semester,
): Result<Subject> {
  if (!subject.name || !subject.name.trim()) {
    return err("INVALID_SUBJECT_NAME", "Nome da disciplina é obrigatório.", {
      field: "name",
    });
  }

  if (!Number.isFinite(subject.hoursPerClass) || subject.hoursPerClass <= 0) {
    return err(
      "INVALID_WORKLOAD",
      "Duração por aula deve ser um número positivo.",
      { field: "hoursPerClass" },
    );
  }

  if (
    !Number.isFinite(subject.minAttendancePct) ||
    subject.minAttendancePct < 0 ||
    subject.minAttendancePct > 100
  ) {
    return err(
      "INVALID_MIN_ATTENDANCE",
      "Frequência mínima deve estar entre 0% e 100%.",
      { field: "minAttendancePct" },
    );
  }

  if (!Number.isFinite(subject.passingGrade) || subject.passingGrade < 0) {
    return err(
      "INVALID_PASSING_GRADE",
      "Média mínima de aprovação deve ser maior ou igual a 0.",
      { field: "passingGrade" },
    );
  }

  const seenWeekdays = new Set<number>();
  for (const meeting of subject.schedule) {
    if (!meeting || typeof meeting !== "object") {
      return err("INVALID_SCHEDULE", "Registro de horário semanal inválido.", {
        field: "schedule",
      });
    }
    if (
      !Number.isInteger(meeting.weekday) ||
      meeting.weekday < 0 ||
      meeting.weekday > 6
    ) {
      return err("INVALID_SCHEDULE", "Dia da semana inválido (use 0..6).", {
        field: "schedule",
      });
    }
    if (seenWeekdays.has(meeting.weekday)) {
      return err(
        "INVALID_SCHEDULE",
        `Dia da semana duplicado na grade (${meeting.weekday}).`,
        { field: "schedule" },
      );
    }
    if (!Number.isInteger(meeting.classesCount) || meeting.classesCount < 1) {
      return err(
        "INVALID_SCHEDULE",
        "Quantidade de aulas por dia deve ser um inteiro >= 1.",
        { field: "schedule" },
      );
    }
    seenWeekdays.add(meeting.weekday);
  }

  if (subject.workloadMode === "manual") {
    if (
      !Number.isFinite(subject.totalHours) ||
      subject.totalHours <= 0 ||
      subject.hoursPerClass > subject.totalHours
    ) {
      return err(
        "INVALID_WORKLOAD",
        "Carga horária total deve ser positiva e maior ou igual à duração de uma aula.",
        { field: "totalHours" },
      );
    }
  } else if (subject.workloadMode === "calendar") {
    if (subject.schedule.length === 0) {
      return err(
        "EMPTY_CALENDAR_WORKLOAD",
        "Configure ao menos um dia na grade semanal para o modo calendário.",
        { field: "schedule" },
      );
    }
    if (semester && (!semester.startDate || !semester.endDate)) {
      return err(
        "EMPTY_CALENDAR_WORKLOAD",
        "Configure as datas de início e fim do semestre para usar o modo calendário.",
        { field: "workloadMode" },
      );
    }
    if (semester?.startDate && semester?.endDate) {
      const workload = computeCalendarWorkload(
        semester.startDate,
        semester.endDate,
        subject.schedule,
        semester.holidays,
        subject.hoursPerClass,
      );
      if (workload.totalClasses <= 0) {
        return err(
          "EMPTY_CALENDAR_WORKLOAD",
          "Nenhuma aula letiva encontrada no período configurado (verifique grade e feriados).",
          { field: "schedule" },
        );
      }
    }
  } else {
    return err("INVALID_WORKLOAD", "Modo de carga horária inválido.", {
      field: "workloadMode",
    });
  }

  if (!VALID_GRADING_MODES.has(subject.gradingMode)) {
    return err("INVALID_WORKLOAD", "Modo de cálculo de notas inválido.", {
      field: "gradingMode",
    });
  }

  return ok(subject);
}

export function validateAbsence(absence: Absence): Result<Absence> {
  if (!isValidIsoDate(absence.date)) {
    return err("INVALID_ABSENCE", "Data da falta deve estar em formato YYYY-MM-DD.", {
      field: "date",
    });
  }
  if (!Number.isInteger(absence.classesMissed) || absence.classesMissed < 1) {
    return err(
      "INVALID_ABSENCE",
      "Quantidade de aulas perdidas deve ser um inteiro >= 1.",
      { field: "classesMissed" },
    );
  }
  return ok(absence);
}

export function validateGradeVariable(
  variable: GradeVariable,
  existing: GradeVariable[],
): Result<GradeVariable> {
  const trimmedName = variable.name.trim();
  if (!IDENTIFIER_RE.test(trimmedName)) {
    return err(
      "INVALID_VARIABLE_NAME",
      `Identificador inválido: "${variable.name}". Use letras, números e "_" começando por letra ou "_".`,
      { field: "name" },
    );
  }

  const normalized = trimmedName.toLowerCase();
  if (RESERVED_SET.has(normalized)) {
    return err(
      "INVALID_VARIABLE_NAME",
      `"${trimmedName}" é uma função reservada e não pode ser usada como nome de variável.`,
      { field: "name" },
    );
  }

  const hasDuplicate = existing.some(
    (other) =>
      other.id !== variable.id && other.name.trim().toLowerCase() === normalized,
  );
  if (hasDuplicate) {
    return err(
      "DUPLICATE_VARIABLE",
      `Já existe uma variável com o identificador "${trimmedName}" nesta disciplina.`,
      { field: "name" },
    );
  }

  if (!Number.isFinite(variable.maxGrade) || variable.maxGrade <= 0) {
    return err("INVALID_GRADE_VALUE", "Nota máxima deve ser maior que zero.", {
      field: "maxGrade",
    });
  }

  if (!Number.isFinite(variable.weight) || variable.weight < 0) {
    return err("INVALID_GRADE_VALUE", "Peso da avaliação deve ser maior ou igual a zero.", {
      field: "weight",
    });
  }

  if (variable.score !== null) {
    if (
      !Number.isFinite(variable.score) ||
      variable.score < 0 ||
      variable.score > variable.maxGrade
    ) {
      return err(
        "INVALID_GRADE_VALUE",
        `Nota deve estar entre 0 e ${variable.maxGrade}.`,
        { field: "score" },
      );
    }
  }

  return ok(variable);
}
