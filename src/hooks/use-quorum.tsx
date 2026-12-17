"use client";

import * as React from "react";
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

  const activeSemester = React.useMemo(() => {
    if (semesters.length === 0) return null;
    return semesters.find((s) => s.isActive) ?? semesters[0];
  }, [semesters]);

  const refresh = React.useCallback(async () => {
    try {
      setStorageError(null);
      const repo = getRepository();
      const semList = await repo.listSemesters();
      setSemesters(semList);

      const active = semList.find((s) => s.isActive) ?? semList[0] ?? null;
      if (!active) {
        setSubjects([]);
        setAbsencesBySubject({});
        setVariablesBySubject({});
        return;
      }

      const subList = await repo.listSubjectsBySemester(active.id);
      const absEntries = await Promise.all(
        subList.map(async (sub) => [
          sub.id,
          await repo.listAbsencesBySubject(sub.id),
        ] as const),
      );
      const varEntries = await Promise.all(
        subList.map(async (sub) => [
          sub.id,
          await repo.listGradeVariablesBySubject(sub.id),
        ] as const),
      );

      setSubjects(subList);
      setAbsencesBySubject(Object.fromEntries(absEntries));
      setVariablesBySubject(Object.fromEntries(varEntries));
    } catch (error) {
      setStorageError(
        error instanceof Error
          ? error.message
          : "Não foi possível acessar o armazenamento local do navegador.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    setRuntimeTarget(detectRuntime());
    void refresh();
  }, [refresh]);

  const saveSemester = React.useCallback(
    async (semester: Semester): Promise<Result<Semester>> => {
      const valid = validateSemester(semester);
      if (!valid.ok) return valid;
      const repo = getRepository();
      await repo.saveSemester(semester);
      if (semester.isActive || semesters.length === 0) {
        await repo.setActiveSemester(semester.id);
      }
      await refresh();
      return ok(semester);
    },
    [refresh, semesters.length],
  );

  const selectSemester = React.useCallback(
    async (semesterId: string) => {
      const repo = getRepository();
      await repo.setActiveSemester(semesterId);
      await refresh();
    },
    [refresh],
  );

  const deleteSemester = React.useCallback(
    async (semesterId: string) => {
      const repo = getRepository();
      await repo.deleteSemester(semesterId);
      await refresh();
    },
    [refresh],
  );

  const saveSubject = React.useCallback(
    async (subject: Subject): Promise<Result<Subject>> => {
      const sem = semesters.find((s) => s.id === subject.semesterId);
      const valid = validateSubject(subject, sem);
      if (!valid.ok) return valid;
      const repo = getRepository();
      await repo.saveSubject(subject);
      await refresh();
      return ok(subject);
    },
    [refresh, semesters],
  );

  const deleteSubject = React.useCallback(
    async (subjectId: string) => {
      const repo = getRepository();
      await repo.deleteSubject(subjectId);
      await refresh();
    },
    [refresh],
  );

  const saveAbsence = React.useCallback(
    async (absence: Absence): Promise<Result<Absence>> => {
      const valid = validateAbsence(absence);
      if (!valid.ok) return valid;
      const repo = getRepository();
      await repo.saveAbsence(absence);
      await refresh();
      return ok(absence);
    },
    [refresh],
  );

  const deleteAbsence = React.useCallback(
    async (absenceId: string) => {
      const repo = getRepository();
      await repo.deleteAbsence(absenceId);
      await refresh();
    },
    [refresh],
  );

  const saveGradeVariable = React.useCallback(
    async (variable: GradeVariable): Promise<Result<GradeVariable>> => {
      const existing = variablesBySubject[variable.subjectId] ?? [];
      const valid = validateGradeVariable(variable, existing);
      if (!valid.ok) return valid;
      const repo = getRepository();
      await repo.saveGradeVariable(variable);
      await refresh();
      return ok(variable);
    },
    [refresh, variablesBySubject],
  );

  const deleteGradeVariable = React.useCallback(
    async (variableId: string) => {
      const repo = getRepository();
      await repo.deleteGradeVariable(variableId);
      await refresh();
    },
    [refresh],
  );

  const loadDemoData = React.useCallback(async () => {
    const repo = getRepository();
    await repo.importAll(createDemoSeed());
    await refresh();
  }, [refresh]);

  const exportBackupJson = React.useCallback(async () => {
    const repo = getRepository();
    const payload = await repo.exportAll();
    return serializeBackup(payload.data, payload.exportedAt);
  }, []);

  const importBackupJson = React.useCallback(
    async (rawJson: string): Promise<Result<BackupPayloadV1>> => {
      const parsed = parseBackupJson(rawJson);
      if (!parsed.ok) return parsed;
      const repo = getRepository();
      await repo.importAll(parsed.value);
      await refresh();
      return ok(parsed.value);
    },
    [refresh],
  );

  const clearAllData = React.useCallback(async () => {
    const repo = getRepository();
    await repo.clearAll();
    await refresh();
  }, [refresh]);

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
