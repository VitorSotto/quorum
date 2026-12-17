import {
  type Absence,
  type BackupPayloadV1,
  type GradeVariable,
  type Result,
  type Semester,
  type Subject,
  err,
  ok,
} from "./types";
import {
  validateAbsence,
  validateGradeVariable,
  validateSemester,
  validateSubject,
} from "./validation";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isOptionalString(value: unknown): value is string | undefined {
  return value === undefined || typeof value === "string";
}

export function serializeBackup(
  data: BackupPayloadV1["data"],
  exportedAt = new Date().toISOString(),
): string {
  const payload: BackupPayloadV1 = {
    schemaVersion: 1,
    exportedAt,
    app: "quorum",
    data,
  };
  return JSON.stringify(payload, null, 2);
}

export function validateBackupPayload(
  raw: unknown,
): Result<BackupPayloadV1> {
  if (!isRecord(raw)) {
    return err("INVALID_BACKUP_SCHEMA", "O backup deve ser um objeto JSON válido.");
  }

  if (raw.schemaVersion !== 1 || raw.app !== "quorum") {
    return err(
      "INVALID_BACKUP_SCHEMA",
      "Versão de schema ou identificador do aplicativo incompatível.",
    );
  }

  if (!isNonEmptyString(raw.exportedAt) || !isRecord(raw.data)) {
    return err("INVALID_BACKUP_SCHEMA", "Estrutura de dados do backup incompleta.");
  }

  const { semesters, subjects, absences, gradeVariables } = raw.data;
  if (
    !Array.isArray(semesters) ||
    !Array.isArray(subjects) ||
    !Array.isArray(absences) ||
    !Array.isArray(gradeVariables)
  ) {
    return err(
      "INVALID_BACKUP_SCHEMA",
      "Coleções de semestres, disciplinas, faltas e avaliações devem ser listas.",
    );
  }

  const semesterById = new Map<string, Semester>();
  let activeSemesterCount = 0;
  for (const item of semesters) {
    if (
      !isRecord(item) ||
      !isNonEmptyString(item.id) ||
      typeof item.name !== "string" ||
      !isOptionalString(item.startDate) ||
      !isOptionalString(item.endDate) ||
      typeof item.isActive !== "boolean" ||
      !Array.isArray(item.holidays) ||
      !isNonEmptyString(item.createdAt) ||
      !isNonEmptyString(item.updatedAt)
    ) {
      return err("INVALID_BACKUP_SCHEMA", "Registro de semestre malformado no backup.");
    }
    for (const h of item.holidays) {
      if (
        !isRecord(h) ||
        typeof h.date !== "string" ||
        typeof h.name !== "string" ||
        (h.source !== "national" && h.source !== "custom")
      ) {
        return err("INVALID_BACKUP_SCHEMA", "Registro de feriado malformado no backup.");
      }
    }
    if (item.isActive) {
      activeSemesterCount += 1;
      if (activeSemesterCount > 1) {
        return err(
          "INVALID_BACKUP_SCHEMA",
          "O backup contém mais de um semestre ativo simultaneamente.",
        );
      }
    }
    if (semesterById.has(item.id)) {
      return err("INVALID_BACKUP_SCHEMA", `ID de semestre duplicado: "${item.id}".`);
    }
    const sem = item as unknown as Semester;
    const valid = validateSemester(sem);
    if (!valid.ok) {
      return err("INVALID_BACKUP_SCHEMA", `Semestre inválido no backup: ${valid.error.message}`);
    }
    semesterById.set(sem.id, sem);
  }

  const subjectById = new Map<string, Subject>();
  for (const item of subjects) {
    if (
      !isRecord(item) ||
      !isNonEmptyString(item.id) ||
      !isNonEmptyString(item.semesterId) ||
      typeof item.name !== "string" ||
      !isOptionalString(item.code) ||
      typeof item.workloadMode !== "string" ||
      typeof item.totalHours !== "number" ||
      !Number.isFinite(item.totalHours) ||
      typeof item.hoursPerClass !== "number" ||
      typeof item.minAttendancePct !== "number" ||
      typeof item.passingGrade !== "number" ||
      typeof item.gradingMode !== "string" ||
      !isOptionalString(item.formula) ||
      !Array.isArray(item.schedule) ||
      !isNonEmptyString(item.createdAt) ||
      !isNonEmptyString(item.updatedAt)
    ) {
      return err("INVALID_BACKUP_SCHEMA", "Registro de disciplina malformado no backup.");
    }
    for (const m of item.schedule) {
      if (
        !isRecord(m) ||
        typeof m.weekday !== "number" ||
        typeof m.classesCount !== "number"
      ) {
        return err(
          "INVALID_BACKUP_SCHEMA",
          "Registro de grade semanal malformado no backup.",
        );
      }
    }
    if (subjectById.has(item.id)) {
      return err("INVALID_BACKUP_SCHEMA", `ID de disciplina duplicado: "${item.id}".`);
    }
    const sem = semesterById.get(item.semesterId);
    if (!sem) {
      return err(
        "INVALID_BACKUP_SCHEMA",
        `Disciplina "${item.name}" referencia semestre inexistente "${item.semesterId}".`,
      );
    }
    const sub = item as unknown as Subject;
    const valid = validateSubject(sub, sem);
    if (!valid.ok) {
      return err("INVALID_BACKUP_SCHEMA", `Disciplina inválida no backup: ${valid.error.message}`);
    }
    subjectById.set(sub.id, sub);
  }

  const absenceIds = new Set<string>();
  for (const item of absences) {
    if (
      !isRecord(item) ||
      !isNonEmptyString(item.id) ||
      !isNonEmptyString(item.subjectId) ||
      typeof item.date !== "string" ||
      typeof item.classesMissed !== "number" ||
      !isOptionalString(item.note) ||
      !isNonEmptyString(item.createdAt)
    ) {
      return err("INVALID_BACKUP_SCHEMA", "Registro de falta malformado no backup.");
    }
    if (absenceIds.has(item.id)) {
      return err("INVALID_BACKUP_SCHEMA", `ID de falta duplicado: "${item.id}".`);
    }
    if (!subjectById.has(item.subjectId)) {
      return err(
        "INVALID_BACKUP_SCHEMA",
        `Falta "${item.id}" referencia disciplina inexistente "${item.subjectId}".`,
      );
    }
    const abs = item as unknown as Absence;
    const valid = validateAbsence(abs);
    if (!valid.ok) {
      return err("INVALID_BACKUP_SCHEMA", `Falta inválida no backup: ${valid.error.message}`);
    }
    absenceIds.add(abs.id);
  }

  const varIds = new Set<string>();
  const varsBySubject = new Map<string, GradeVariable[]>();
  for (const item of gradeVariables) {
    if (
      !isRecord(item) ||
      !isNonEmptyString(item.id) ||
      !isNonEmptyString(item.subjectId) ||
      typeof item.name !== "string" ||
      typeof item.label !== "string" ||
      typeof item.maxGrade !== "number" ||
      typeof item.weight !== "number" ||
      (item.score !== null && typeof item.score !== "number") ||
      typeof item.sortOrder !== "number" ||
      !Number.isInteger(item.sortOrder)
    ) {
      return err(
        "INVALID_BACKUP_SCHEMA",
        "Registro de avaliação malformado no backup.",
      );
    }
    if (varIds.has(item.id)) {
      return err("INVALID_BACKUP_SCHEMA", `ID de avaliação duplicado: "${item.id}".`);
    }
    if (!subjectById.has(item.subjectId)) {
      return err(
        "INVALID_BACKUP_SCHEMA",
        `Avaliação "${item.name}" referencia disciplina inexistente "${item.subjectId}".`,
      );
    }
    const gv = item as unknown as GradeVariable;
    const existing = varsBySubject.get(gv.subjectId) ?? [];
    const valid = validateGradeVariable(gv, existing);
    if (!valid.ok) {
      return err("INVALID_BACKUP_SCHEMA", `Avaliação inválida no backup: ${valid.error.message}`);
    }
    existing.push(gv);
    varsBySubject.set(gv.subjectId, existing);
    varIds.add(gv.id);
  }

  return ok({
    schemaVersion: 1,
    exportedAt: raw.exportedAt,
    app: "quorum",
    data: {
      semesters: semesters as Semester[],
      subjects: subjects as Subject[],
      absences: absences as Absence[],
      gradeVariables: gradeVariables as GradeVariable[],
    },
  });
}

export function parseBackupJson(rawJson: string): Result<BackupPayloadV1> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return err("INVALID_BACKUP_SCHEMA", "Arquivo JSON malformado.");
  }
  return validateBackupPayload(parsed);
}
