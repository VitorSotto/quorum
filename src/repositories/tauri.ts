import { invoke as tauriInvoke } from "@tauri-apps/api/core";
import { validateBackupPayload } from "../core/backup";
import type {
  Absence,
  BackupPayloadV1,
  GradeVariable,
  Semester,
  Subject,
} from "../core/types";
import type { QuorumRepository } from "./types";

export type InvokeFn = <T>(
  cmd: string,
  args?: Record<string, unknown>,
) => Promise<T>;

export function createTauriSqliteRepository(
  invokeFn: InvokeFn = tauriInvoke,
): QuorumRepository {
  return {
    listSemesters(): Promise<Semester[]> {
      return invokeFn<Semester[]>("list_semesters");
    },

    saveSemester(semester: Semester): Promise<void> {
      return invokeFn<void>("save_semester", { semester });
    },

    setActiveSemester(semesterId: string): Promise<void> {
      return invokeFn<void>("set_active_semester", { semesterId });
    },

    deleteSemester(semesterId: string): Promise<void> {
      return invokeFn<void>("delete_semester", { semesterId });
    },

    async listSubjectsBySemester(semesterId: string): Promise<Subject[]> {
      const rows = await invokeFn<Subject[]>("list_subjects_by_semester", {
        semesterId,
      });
      return [...rows].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    },

    getSubject(subjectId: string): Promise<Subject | null> {
      return invokeFn<Subject | null>("get_subject", { subjectId });
    },

    saveSubject(subject: Subject): Promise<void> {
      return invokeFn<void>("save_subject", { subject });
    },

    deleteSubject(subjectId: string): Promise<void> {
      return invokeFn<void>("delete_subject", { subjectId });
    },

    listAbsencesBySubject(subjectId: string): Promise<Absence[]> {
      return invokeFn<Absence[]>("list_absences_by_subject", { subjectId });
    },

    saveAbsence(absence: Absence): Promise<void> {
      return invokeFn<void>("save_absence", { absence });
    },

    deleteAbsence(absenceId: string): Promise<void> {
      return invokeFn<void>("delete_absence", { absenceId });
    },

    listGradeVariablesBySubject(subjectId: string): Promise<GradeVariable[]> {
      return invokeFn<GradeVariable[]>("list_grade_variables_by_subject", {
        subjectId,
      });
    },

    saveGradeVariable(variable: GradeVariable): Promise<void> {
      return invokeFn<void>("save_grade_variable", { variable });
    },

    deleteGradeVariable(variableId: string): Promise<void> {
      return invokeFn<void>("delete_grade_variable", { variableId });
    },

    exportAll(): Promise<BackupPayloadV1> {
      return invokeFn<BackupPayloadV1>("export_all");
    },

    async importAll(payload: BackupPayloadV1): Promise<void> {
      const validated = validateBackupPayload(payload);
      if (!validated.ok) {
        throw new Error(validated.error.message);
      }
      await invokeFn<void>("import_all", { payload: validated.value });
    },

    clearAll(): Promise<void> {
      return invokeFn<void>("clear_all");
    },
  };
}
