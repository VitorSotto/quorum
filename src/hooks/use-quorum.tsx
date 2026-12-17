"use client";

import * as React from "react";
import { toast } from "sonner";
import { parseBackupJson, serializeBackup } from "@/core/backup";
import { createDemoSeed } from "@/core/seed";
import {
  type Absence,
  type BackupPayloadV1,
  type GradeVariable,
  type Result,
  type Semester,
  type Subject,
  ok,
} from "@/core/types";
import {
  validateAbsence,
  validateGradeVariable,
  validateSemester,
  validateSubject,
} from "@/core/validation";
import {
  type RuntimeTarget,
  detectRuntime,
  getRepository,
} from "@/repositories/runtime";

interface QuorumContextValue {
  semesters: Semester[];
  activeSemester: Semester | null;
  subjects: Subject[];
  absencesBySubject: Record<string, Absence[]>;
  variablesBySubject: Record<string, GradeVariable[]>;
  runtimeTarget: RuntimeTarget;
  isLoading: boolean;
  storageError: string | null;
  hasAnyData: boolean;
  refresh: () => Promise<void>;
  saveSemester: (semester: Semester) => Promise<Result<Semester>>;
  selectSemester: (semesterId: string) => Promise<void>;
  deleteSemester: (semesterId: string) => Promise<void>;
  saveSubject: (subject: Subject) => Promise<Result<Subject>>;
  deleteSubject: (subjectId: string) => Promise<void>;
  saveAbsence: (absence: Absence) => Promise<Result<Absence>>;
  deleteAbsence: (absenceId: string) => Promise<void>;
  saveGradeVariable: (variable: GradeVariable) => Promise<Result<GradeVariable>>;
  deleteGradeVariable: (variableId: string) => Promise<void>;
  loadDemoData: () => Promise<void>;
  exportBackupJson: () => Promise<string>;
  importBackupJson: (rawJson: string) => Promise<Result<BackupPayloadV1>>;
  clearAllData: () => Promise<void>;
}

const QuorumContext = React.createContext<QuorumContextValue | null>(null);

export function QuorumProvider({ children }: { children: React.ReactNode }) {
  const [semesters, setSemesters] = React.useState<Semester[]>([]);
  const [subjects, setSubjects] = React.useState<Subject[]>([]);
  const [absencesBySubject, setAbsencesBySubject] = React.useState<
    Record<string, Absence[]>
  >({});
  const [variablesBySubject, setVariablesBySubject] = React.useState<
    Record<string, GradeVariable[]>
  >({});
  const [runtimeTarget, setRuntimeTarget] =
    React.useState<RuntimeTarget>("web");
  const [isLoading, setIsLoading] = React.useState(true);
  const [storageError, setStorageError] = React.useState<string | null>(null);
  const refreshSeqRef = React.useRef(0);

  const activeSemester = React.useMemo(() => {
    if (semesters.length === 0) return null;
    return semesters.find((s) => s.isActive) ?? semesters[0];
  }, [semesters]);

  const refresh = React.useCallback(async () => {
    const seq = ++refreshSeqRef.current;
    try {
      setStorageError(null);
      const repo = getRepository();
      const semList = await repo.listSemesters();
      if (seq !== refreshSeqRef.current) return;
      setSemesters(semList);

      const active = semList.find((s) => s.isActive) ?? semList[0] ?? null;
      if (!active) {
        setSubjects([]);
        setAbsencesBySubject({});
        setVariablesBySubject({});
        return;
      }

      const subList = await repo.listSubjectsBySemester(active.id);
      const [absEntries, varEntries] = await Promise.all([
        Promise.all(
          subList.map(async (sub) => [
            sub.id,
            await repo.listAbsencesBySubject(sub.id),
          ] as const),
        ),
        Promise.all(
          subList.map(async (sub) => [
            sub.id,
            await repo.listGradeVariablesBySubject(sub.id),
          ] as const),
        ),
      ]);
      if (seq !== refreshSeqRef.current) return;

      setSubjects(subList);
      setAbsencesBySubject(Object.fromEntries(absEntries));
      setVariablesBySubject(Object.fromEntries(varEntries));
    } catch (error) {
      if (seq !== refreshSeqRef.current) return;
      setStorageError(
        error instanceof Error
          ? error.message
          : "Não foi possível acessar o armazenamento local.",
      );
    } finally {
      if (seq === refreshSeqRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  const reportStorageFailure = React.useCallback((action: string, error: unknown) => {
    const detail = error instanceof Error ? error.message : String(error);
    toast.error(`Erro ao ${action}: ${detail}`);
  }, []);

  React.useEffect(() => {
    setRuntimeTarget(detectRuntime());
    void refresh();
  }, [refresh]);

  const saveSemester = React.useCallback(
    async (semester: Semester): Promise<Result<Semester>> => {
      const normalized: Semester =
        semesters.length === 0 ? { ...semester, isActive: true } : semester;
      const valid = validateSemester(normalized);
      if (!valid.ok) return valid;
      try {
        const repo = getRepository();
        await repo.saveSemester(normalized);
        await refresh();
        return ok(normalized);
      } catch (error) {
        reportStorageFailure("salvar semestre", error);
        return {
          ok: false,
          error: {
            code: "INVALID_SEMESTER_NAME",
            message:
              error instanceof Error
                ? error.message
                : "Falha ao gravar semestre no armazenamento local.",
          },
        };
      }
    },
    [refresh, reportStorageFailure, semesters.length],
  );

  const selectSemester = React.useCallback(
    async (semesterId: string) => {
      try {
        const repo = getRepository();
        await repo.setActiveSemester(semesterId);
        await refresh();
      } catch (error) {
        reportStorageFailure("alternar semestre", error);
      }
    },
    [refresh, reportStorageFailure],
  );

  const deleteSemester = React.useCallback(
    async (semesterId: string) => {
      try {
        const repo = getRepository();
        await repo.deleteSemester(semesterId);
        await refresh();
      } catch (error) {
        reportStorageFailure("excluir semestre", error);
      }
    },
    [refresh, reportStorageFailure],
  );

  const saveSubject = React.useCallback(
    async (subject: Subject): Promise<Result<Subject>> => {
      const sem = semesters.find((s) => s.id === subject.semesterId);
      const valid = validateSubject(subject, sem);
      if (!valid.ok) return valid;
      try {
        const repo = getRepository();
        await repo.saveSubject(subject);
        await refresh();
        return ok(subject);
      } catch (error) {
        reportStorageFailure("salvar disciplina", error);
        return {
          ok: false,
          error: {
            code: "INVALID_SUBJECT_NAME",
            message:
              error instanceof Error
                ? error.message
                : "Falha ao gravar disciplina no armazenamento local.",
          },
        };
      }
    },
    [refresh, reportStorageFailure, semesters],
  );

  const deleteSubject = React.useCallback(
    async (subjectId: string) => {
      try {
        const repo = getRepository();
        await repo.deleteSubject(subjectId);
        await refresh();
      } catch (error) {
        reportStorageFailure("excluir disciplina", error);
      }
    },
    [refresh, reportStorageFailure],
  );

  const saveAbsence = React.useCallback(
    async (absence: Absence): Promise<Result<Absence>> => {
      const valid = validateAbsence(absence);
      if (!valid.ok) return valid;
      try {
        const repo = getRepository();
        await repo.saveAbsence(absence);
        await refresh();
        return ok(absence);
      } catch (error) {
        reportStorageFailure("salvar falta", error);
        return {
          ok: false,
          error: {
            code: "INVALID_ABSENCE",
            message:
              error instanceof Error
                ? error.message
                : "Falha ao gravar falta no armazenamento local.",
          },
        };
      }
    },
    [refresh, reportStorageFailure],
  );

  const deleteAbsence = React.useCallback(
    async (absenceId: string) => {
      try {
        const repo = getRepository();
        await repo.deleteAbsence(absenceId);
        await refresh();
      } catch (error) {
        reportStorageFailure("excluir falta", error);
      }
    },
    [refresh, reportStorageFailure],
  );

  const saveGradeVariable = React.useCallback(
    async (variable: GradeVariable): Promise<Result<GradeVariable>> => {
      const existing = variablesBySubject[variable.subjectId] ?? [];
      const valid = validateGradeVariable(variable, existing);
      if (!valid.ok) return valid;
      try {
        const repo = getRepository();
        await repo.saveGradeVariable(variable);
        await refresh();
        return ok(variable);
      } catch (error) {
        reportStorageFailure("salvar avaliação", error);
        return {
          ok: false,
          error: {
            code: "INVALID_GRADE_VALUE",
            message:
              error instanceof Error
                ? error.message
                : "Falha ao gravar avaliação no armazenamento local.",
          },
        };
      }
    },
    [refresh, reportStorageFailure, variablesBySubject],
  );

  const deleteGradeVariable = React.useCallback(
    async (variableId: string) => {
      try {
        const repo = getRepository();
        await repo.deleteGradeVariable(variableId);
        await refresh();
      } catch (error) {
        reportStorageFailure("excluir avaliação", error);
      }
    },
    [refresh, reportStorageFailure],
  );

  const loadDemoData = React.useCallback(async () => {
    try {
      const repo = getRepository();
      await repo.importAll(createDemoSeed());
      await refresh();
    } catch (error) {
      reportStorageFailure("carregar dados de demonstração", error);
      throw error;
    }
  }, [refresh, reportStorageFailure]);

  const exportBackupJson = React.useCallback(async () => {
    const repo = getRepository();
    const payload = await repo.exportAll();
    return serializeBackup(payload.data, payload.exportedAt);
  }, []);

  const importBackupJson = React.useCallback(
    async (rawJson: string): Promise<Result<BackupPayloadV1>> => {
      const parsed = parseBackupJson(rawJson);
      if (!parsed.ok) return parsed;
      try {
        const repo = getRepository();
        await repo.importAll(parsed.value);
        await refresh();
        return ok(parsed.value);
      } catch (error) {
        reportStorageFailure("importar backup", error);
        return {
          ok: false,
          error: {
            code: "INVALID_BACKUP_SCHEMA",
            message:
              error instanceof Error
                ? error.message
                : "Falha ao gravar backup no armazenamento local.",
          },
        };
      }
    },
    [refresh, reportStorageFailure],
  );

  const clearAllData = React.useCallback(async () => {
    try {
      const repo = getRepository();
      await repo.clearAll();
      await refresh();
    } catch (error) {
      reportStorageFailure("limpar dados locais", error);
    }
  }, [refresh, reportStorageFailure]);

  const value = React.useMemo<QuorumContextValue>(
    () => ({
      semesters,
      activeSemester,
      subjects,
      absencesBySubject,
      variablesBySubject,
      runtimeTarget,
      isLoading,
      storageError,
      hasAnyData: semesters.length > 0,
      refresh,
      saveSemester,
      selectSemester,
      deleteSemester,
      saveSubject,
      deleteSubject,
      saveAbsence,
      deleteAbsence,
      saveGradeVariable,
      deleteGradeVariable,
      loadDemoData,
      exportBackupJson,
      importBackupJson,
      clearAllData,
    }),
    [
      semesters,
      activeSemester,
      subjects,
      absencesBySubject,
      variablesBySubject,
      runtimeTarget,
      isLoading,
      storageError,
      refresh,
      saveSemester,
      selectSemester,
      deleteSemester,
      saveSubject,
      deleteSubject,
      saveAbsence,
      deleteAbsence,
      saveGradeVariable,
      deleteGradeVariable,
      loadDemoData,
      exportBackupJson,
      importBackupJson,
      clearAllData,
    ],
  );

  return (
    <QuorumContext.Provider value={value}>{children}</QuorumContext.Provider>
  );
}

export function useQuorum(): QuorumContextValue {
  const ctx = React.useContext(QuorumContext);
  if (!ctx) {
    throw new Error("useQuorum must be used within QuorumProvider");
  }
  return ctx;
}
