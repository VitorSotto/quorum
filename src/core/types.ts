export type GradingMode = "guided_arithmetic" | "guided_weighted" | "formula";
export type WorkloadMode = "calendar" | "manual";
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Domingo .. 6 = Sábado
export type AttendanceStatus = "seguro" | "atencao" | "reprovado";

export const RESERVED_IDENTIFIERS = ["avg", "min", "max", "clamp"] as const;
export const EPSILON = 1e-9;

export interface Holiday {
  date: string; // YYYY-MM-DD (único dentro do semestre)
  name: string;
  source: "national" | "custom";
}

export interface Semester {
  id: string;
  name: string;
  startDate?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  holidays: Holiday[];
  isActive: boolean;
  createdAt: string; // ISO-8601
  updatedAt: string;
}

export interface ClassMeeting {
  weekday: Weekday;
  classesCount: number; // inteiro >= 1
}

export interface Subject {
  id: string;
  semesterId: string;
  name: string;
  code?: string;
  workloadMode: WorkloadMode;
  totalHours: number; // > 0 (usado em modo manual ou referência)
  hoursPerClass: number; // > 0 (padrão 4 para 60h, 2 para 30h; customizável)
  schedule: ClassMeeting[];
  minAttendancePct: number; // 0..100
  passingGrade: number; // >= 0
  gradingMode: GradingMode;
  formula?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Absence {
  id: string;
  subjectId: string;
  date: string; // YYYY-MM-DD
  classesMissed: number; // inteiro >= 1
  note?: string;
  createdAt: string;
}

export interface GradeVariable {
  id: string;
  subjectId: string;
  name: string; // ex: "P1", "SUB"
  label: string;
  maxGrade: number; // > 0
  weight: number; // >= 0
  score: number | null; // null = pendente
  sortOrder: number;
}

export interface BackupPayloadV1 {
  schemaVersion: 1;
  exportedAt: string;
  app: "quorum";
  data: {
    semesters: Semester[];
    subjects: Subject[];
    absences: Absence[];
    gradeVariables: GradeVariable[];
  };
}

export type DomainErrorCode =
  | "INVALID_SEMESTER_NAME"
  | "INVALID_SEMESTER_DATES"
  | "INVALID_HOLIDAY"
  | "INVALID_SUBJECT_NAME"
  | "EMPTY_CALENDAR_WORKLOAD"
  | "INVALID_SCHEDULE"
  | "INVALID_WORKLOAD"
  | "INVALID_MIN_ATTENDANCE"
  | "INVALID_PASSING_GRADE"
  | "INVALID_ABSENCE"
  | "INVALID_VARIABLE_NAME"
  | "DUPLICATE_VARIABLE"
  | "INVALID_GRADE_VALUE"
  | "NO_GRADE_VARIABLES"
  | "ZERO_TOTAL_WEIGHT"
  | "SYNTAX_ERROR"
  | "UNKNOWN_FUNCTION"
  | "INVALID_ARITY"
  | "INVALID_CLAMP_BOUNDS"
  | "UNKNOWN_VARIABLE"
  | "DIVISION_BY_ZERO"
  | "NON_FINITE_RESULT"
  | "EXPRESSION_TOO_COMPLEX"
  | "INVALID_BACKUP_SCHEMA";

export interface DomainError {
  code: DomainErrorCode;
  message: string;
  position?: number;
  field?: string;
}

export type Result<T> =
  | { ok: true; value: T }
  | { ok: false; error: DomainError };

export function ok<T>(value: T): Result<T> {
  return { ok: true, value };
}

export function err<T = never>(
  code: DomainErrorCode,
  message: string,
  extra?: { position?: number; field?: string },
): Result<T> {
  return {
    ok: false,
    error: { code, message, ...extra },
  };
}
