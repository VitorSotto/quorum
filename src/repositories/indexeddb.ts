import { type DBSchema, type IDBPDatabase, openDB } from "idb";
import { validateBackupPayload } from "../core/backup";
import type {
  Absence,
  BackupPayloadV1,
  GradeVariable,
  Semester,
  Subject,
} from "../core/types";
import type { QuorumRepository } from "./types";

interface QuorumDbSchema extends DBSchema {
  semesters: {
    key: string;
    value: Semester;
  };
  subjects: {
    key: string;
    value: Subject;
    indexes: { "by-semesterId": string };
  };
  absences: {
    key: string;
    value: Absence;
    indexes: { "by-subjectId": string };
  };
  gradeVariables: {
    key: string;
    value: GradeVariable;
    indexes: { "by-subjectId": string };
  };
}

const DEFAULT_DB_NAME = "quorum-local-db";
const DB_VERSION = 1;

export function createIndexedDbRepository(
  dbName = DEFAULT_DB_NAME,
): QuorumRepository {
  let dbPromise: Promise<IDBPDatabase<QuorumDbSchema>> | null = null;

  const getDb = () => {
    if (!dbPromise) {
      dbPromise = openDB<QuorumDbSchema>(dbName, DB_VERSION, {
        upgrade(db) {
          if (!db.objectStoreNames.contains("semesters")) {
            db.createObjectStore("semesters", { keyPath: "id" });
          }
          if (!db.objectStoreNames.contains("subjects")) {
            const subjects = db.createObjectStore("subjects", { keyPath: "id" });
            subjects.createIndex("by-semesterId", "semesterId");
          }
          if (!db.objectStoreNames.contains("absences")) {
            const absences = db.createObjectStore("absences", { keyPath: "id" });
            absences.createIndex("by-subjectId", "subjectId");
          }
          if (!db.objectStoreNames.contains("gradeVariables")) {
            const vars = db.createObjectStore("gradeVariables", {
              keyPath: "id",
            });
            vars.createIndex("by-subjectId", "subjectId");
          }
        },
      });
    }
    return dbPromise;
  };

  return {
    async listSemesters(): Promise<Semester[]> {
      const db = await getDb();
      const rows = await db.getAll("semesters");
      return rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    },

    async saveSemester(semester: Semester): Promise<void> {
      const db = await getDb();
      const tx = db.transaction("semesters", "readwrite");
      if (semester.isActive) {
        const all = await tx.store.getAll();
        for (const existing of all) {
          if (existing.id !== semester.id && existing.isActive) {
            await tx.store.put({ ...existing, isActive: false });
          }
        }
      }
      await tx.store.put(semester);
      await tx.done;
    },

    async setActiveSemester(semesterId: string): Promise<void> {
      const db = await getDb();
      const tx = db.transaction("semesters", "readwrite");
      const all = await tx.store.getAll();
      if (!all.some((s) => s.id === semesterId)) {
        await tx.done;
        return;
      }
      for (const sem of all) {
        const shouldBeActive = sem.id === semesterId;
        if (sem.isActive !== shouldBeActive) {
          await tx.store.put({ ...sem, isActive: shouldBeActive });
        }
      }
      await tx.done;
    },

    async deleteSemester(semesterId: string): Promise<void> {
      const db = await getDb();
      const tx = db.transaction(
        ["semesters", "subjects", "absences", "gradeVariables"],
        "readwrite",
      );

      const targetSem = await tx.objectStore("semesters").get(semesterId);
      const subjects = await tx
        .objectStore("subjects")
        .index("by-semesterId")
        .getAll(semesterId);

      for (const sub of subjects) {
        const absKeys = await tx
          .objectStore("absences")
          .index("by-subjectId")
          .getAllKeys(sub.id);
        for (const key of absKeys) {
          await tx.objectStore("absences").delete(key);
        }

        const varKeys = await tx
          .objectStore("gradeVariables")
          .index("by-subjectId")
          .getAllKeys(sub.id);
        for (const key of varKeys) {
          await tx.objectStore("gradeVariables").delete(key);
        }

        await tx.objectStore("subjects").delete(sub.id);
      }

      await tx.objectStore("semesters").delete(semesterId);

      // If the active semester was deleted, activate the most recent remaining one
      if (targetSem?.isActive) {
        const remaining = await tx.objectStore("semesters").getAll();
        if (remaining.length > 0 && !remaining.some((s) => s.isActive)) {
          remaining.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          await tx
            .objectStore("semesters")
            .put({ ...remaining[0], isActive: true });
        }
      }

      await tx.done;
    },

    async listSubjectsBySemester(semesterId: string): Promise<Subject[]> {
      const db = await getDb();
      const rows = await db.getAllFromIndex(
        "subjects",
        "by-semesterId",
        semesterId,
      );
      return rows.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    },

    async getSubject(subjectId: string): Promise<Subject | null> {
      const db = await getDb();
      return (await db.get("subjects", subjectId)) ?? null;
    },

    async saveSubject(subject: Subject): Promise<void> {
      const db = await getDb();
      await db.put("subjects", subject);
    },

    async deleteSubject(subjectId: string): Promise<void> {
      const db = await getDb();
      const tx = db.transaction(
        ["subjects", "absences", "gradeVariables"],
        "readwrite",
      );

      const absKeys = await tx
        .objectStore("absences")
        .index("by-subjectId")
        .getAllKeys(subjectId);
      for (const key of absKeys) {
        await tx.objectStore("absences").delete(key);
      }

      const varKeys = await tx
        .objectStore("gradeVariables")
        .index("by-subjectId")
        .getAllKeys(subjectId);
      for (const key of varKeys) {
        await tx.objectStore("gradeVariables").delete(key);
      }

      await tx.objectStore("subjects").delete(subjectId);
      await tx.done;
    },

    async listAbsencesBySubject(subjectId: string): Promise<Absence[]> {
      const db = await getDb();
      const rows = await db.getAllFromIndex(
        "absences",
        "by-subjectId",
        subjectId,
      );
      return rows.sort((a, b) => b.date.localeCompare(a.date));
    },

    async saveAbsence(absence: Absence): Promise<void> {
      const db = await getDb();
      await db.put("absences", absence);
    },

    async deleteAbsence(absenceId: string): Promise<void> {
      const db = await getDb();
      await db.delete("absences", absenceId);
    },

    async listGradeVariablesBySubject(
      subjectId: string,
    ): Promise<GradeVariable[]> {
      const db = await getDb();
      const rows = await db.getAllFromIndex(
        "gradeVariables",
        "by-subjectId",
        subjectId,
      );
      return rows.sort((a, b) => a.sortOrder - b.sortOrder);
    },

    async saveGradeVariable(variable: GradeVariable): Promise<void> {
      const db = await getDb();
      await db.put("gradeVariables", variable);
    },

    async deleteGradeVariable(variableId: string): Promise<void> {
      const db = await getDb();
      await db.delete("gradeVariables", variableId);
    },

    async exportAll(): Promise<BackupPayloadV1> {
      const db = await getDb();
      const tx = db.transaction(
        ["semesters", "subjects", "absences", "gradeVariables"],
        "readonly",
      );
      const [semesters, subjects, absences, gradeVariables] = await Promise.all(
        [
          tx.objectStore("semesters").getAll(),
          tx.objectStore("subjects").getAll(),
          tx.objectStore("absences").getAll(),
          tx.objectStore("gradeVariables").getAll(),
        ],
      );
      await tx.done;

      return {
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        app: "quorum",
        data: {
          semesters: semesters.sort((a, b) =>
            a.createdAt.localeCompare(b.createdAt),
          ),
          subjects: subjects.sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
          absences: absences.sort((a, b) => b.date.localeCompare(a.date)),
          gradeVariables: gradeVariables.sort((a, b) => a.sortOrder - b.sortOrder),
        },
      };
    },

    async importAll(payload: BackupPayloadV1): Promise<void> {
      const validated = validateBackupPayload(payload);
      if (!validated.ok) {
        throw new Error(validated.error.message);
      }

      const db = await getDb();
      const tx = db.transaction(
        ["semesters", "subjects", "absences", "gradeVariables"],
        "readwrite",
      );

      await Promise.all([
        tx.objectStore("semesters").clear(),
        tx.objectStore("subjects").clear(),
        tx.objectStore("absences").clear(),
        tx.objectStore("gradeVariables").clear(),
      ]);

      for (const sem of validated.value.data.semesters) {
        await tx.objectStore("semesters").put(sem);
      }
      for (const sub of validated.value.data.subjects) {
        await tx.objectStore("subjects").put(sub);
      }
      for (const abs of validated.value.data.absences) {
        await tx.objectStore("absences").put(abs);
      }
      for (const gv of validated.value.data.gradeVariables) {
        await tx.objectStore("gradeVariables").put(gv);
      }

      await tx.done;
    },

    async clearAll(): Promise<void> {
      const db = await getDb();
      const tx = db.transaction(
        ["semesters", "subjects", "absences", "gradeVariables"],
        "readwrite",
      );
      await Promise.all([
        tx.objectStore("semesters").clear(),
        tx.objectStore("subjects").clear(),
        tx.objectStore("absences").clear(),
        tx.objectStore("gradeVariables").clear(),
      ]);
      await tx.done;
    },
  };
}
