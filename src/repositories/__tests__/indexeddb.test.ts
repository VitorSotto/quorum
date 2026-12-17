import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { createDemoSeed } from "../../core/seed";
import type { Absence, BackupPayloadV1, GradeVariable, Semester, Subject } from "../../core/types";
import { createIndexedDbRepository } from "../indexeddb";
import { detectRuntime } from "../runtime";
import type { QuorumRepository } from "../types";

let repo: QuorumRepository;
let dbSeq = 0;

beforeEach(() => {
  dbSeq += 1;
  repo = createIndexedDbRepository(`quorum-test-db-${dbSeq}`);
});

describe("IndexedDbRepository", () => {
  it("supports full CRUD for semesters (with holidays), subjects (with schedule), absences, and grade variables", async () => {
    const sem: Semester = {
      id: "sem-1",
      name: "2026/2",
      startDate: "2026-08-03",
      endDate: "2026-12-05",
      holidays: [
        { date: "2026-09-07", name: "Independência", source: "national" },
        { date: "2026-10-13", name: "Recesso", source: "custom" },
      ],
      isActive: true,
      createdAt: "2026-08-01T00:00:00.000Z",
      updatedAt: "2026-08-01T00:00:00.000Z",
    };
    await repo.saveSemester(sem);
    const semesters = await repo.listSemesters();
    expect(semesters).toEqual([sem]);

    const sub: Subject = {
      id: "sub-1",
      semesterId: "sem-1",
      name: "IA Generativa",
      code: "1004767",
      workloadMode: "calendar",
      totalHours: 64,
      hoursPerClass: 2,
      schedule: [
        { weekday: 1, classesCount: 1 },
        { weekday: 3, classesCount: 2 },
      ],
      minAttendancePct: 75,
      passingGrade: 6,
      gradingMode: "formula",
      formula: "0.5 * P1 + 0.5 * P2",
      createdAt: "2026-08-01T00:00:00.000Z",
      updatedAt: "2026-08-01T00:00:00.000Z",
    };
    await repo.saveSubject(sub);
    expect(await repo.getSubject("sub-1")).toEqual(sub);
    expect(await repo.listSubjectsBySemester("sem-1")).toEqual([sub]);

    const abs: Absence = {
      id: "abs-1",
      subjectId: "sub-1",
      date: "2026-08-10",
      classesMissed: 2,
      note: "Consulta",
      createdAt: "2026-08-10T10:00:00.000Z",
    };
    await repo.saveAbsence(abs);
    expect(await repo.listAbsencesBySubject("sub-1")).toEqual([abs]);

    const gv: GradeVariable = {
      id: "var-1",
      subjectId: "sub-1",
      name: "P1",
      label: "Prova 1",
      maxGrade: 10,
      weight: 5,
      score: 8.5,
      sortOrder: 0,
    };
    await repo.saveGradeVariable(gv);
    expect(await repo.listGradeVariablesBySubject("sub-1")).toEqual([gv]);

    await repo.deleteAbsence("abs-1");
    expect(await repo.listAbsencesBySubject("sub-1")).toEqual([]);
    await repo.deleteGradeVariable("var-1");
    expect(await repo.listGradeVariablesBySubject("sub-1")).toEqual([]);
  });

  it("ensures only one active semester when calling setActiveSemester", async () => {
    const s1: Semester = {
      id: "sem-1",
      name: "2026/1",
      holidays: [],
      isActive: true,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };
    const s2: Semester = {
      id: "sem-2",
      name: "2026/2",
      holidays: [],
      isActive: false,
      createdAt: "2026-08-01T00:00:00.000Z",
      updatedAt: "2026-08-01T00:00:00.000Z",
    };
    await repo.saveSemester(s1);
    await repo.saveSemester(s2);
    await repo.setActiveSemester("sem-2");

    const list = await repo.listSemesters();
    expect(list.find((s) => s.id === "sem-1")?.isActive).toBe(false);
    expect(list.find((s) => s.id === "sem-2")?.isActive).toBe(true);

    // Unknown ID must not deactivate existing active semester
    await repo.setActiveSemester("non-existent-id");
    const afterUnknown = await repo.listSemesters();
    expect(afterUnknown.find((s) => s.id === "sem-2")?.isActive).toBe(true);

    // Saving a new semester with isActive: true must deactivate previously active ones atomically
    await repo.saveSemester({
      ...s1,
      id: "sem-3",
      name: "2027/1",
      isActive: true,
    });
    const afterSaveActive = await repo.listSemesters();
    expect(afterSaveActive.filter((s) => s.isActive).map((s) => s.id)).toEqual([
      "sem-3",
    ]);
  });

  it("cascades deleteSubject and deleteSemester without leaving orphan children and promotes remaining active semester", async () => {
    const seed = createDemoSeed();
    await repo.importAll(seed);

    const extraSem: Semester = {
      id: "sem-extra",
      name: "2027/1",
      holidays: [],
      isActive: false,
      createdAt: "2027-01-01T00:00:00.000Z",
      updatedAt: "2027-01-01T00:00:00.000Z",
    };
    await repo.saveSemester(extraSem);

    // Delete single subject -> removes its absences and variables only
    await repo.deleteSubject("demo-sub-ia");
    expect(await repo.getSubject("demo-sub-ia")).toBeNull();
    expect(await repo.listAbsencesBySubject("demo-sub-ia")).toEqual([]);
    expect(await repo.listGradeVariablesBySubject("demo-sub-ia")).toEqual([]);

    // Delete active demo semester -> removes all remaining demo subjects/absences/vars and activates extraSem
    await repo.deleteSemester("demo-sem-2026-2");
    const exported = await repo.exportAll();
    expect(exported.data.semesters).toHaveLength(1);
    expect(exported.data.semesters[0].id).toBe("sem-extra");
    expect(exported.data.semesters[0].isActive).toBe(true);
    expect(exported.data.subjects).toEqual([]);
    expect(exported.data.absences).toEqual([]);
    expect(exported.data.gradeVariables).toEqual([]);
  });

  it("round-trips exportAll, clearAll, and importAll using the demo seed", async () => {
    const seed = createDemoSeed();
    await repo.importAll(seed);

    const exported = await repo.exportAll();
    expect(exported.schemaVersion).toBe(1);
    expect(exported.app).toBe("quorum");
    expect(exported.data.semesters).toHaveLength(seed.data.semesters.length);
    expect(exported.data.subjects).toHaveLength(seed.data.subjects.length);
    expect(exported.data.absences).toHaveLength(seed.data.absences.length);
    expect(exported.data.gradeVariables).toHaveLength(seed.data.gradeVariables.length);

    await repo.clearAll();
    const afterClear = await repo.exportAll();
    expect(afterClear.data.semesters).toEqual([]);
    expect(afterClear.data.subjects).toEqual([]);
    expect(afterClear.data.absences).toEqual([]);
    expect(afterClear.data.gradeVariables).toEqual([]);
  });

  it("rejects invalid backup payload atomically before wiping existing IndexedDB data", async () => {
    const seed = createDemoSeed();
    await repo.importAll(seed);

    const invalidPayload: BackupPayloadV1 = {
      ...seed,
      data: {
        ...seed.data,
        subjects: [
          {
            ...seed.data.subjects[0],
            semesterId: "non-existent-semester",
          },
        ],
      },
    };

    await expect(repo.importAll(invalidPayload)).rejects.toThrow();

    // Existing data must remain completely intact
    const intact = await repo.exportAll();
    expect(intact.data.semesters).toHaveLength(seed.data.semesters.length);
    expect(intact.data.subjects).toHaveLength(seed.data.subjects.length);
  });

  it("detects web runtime when Tauri globals are absent", () => {
    expect(detectRuntime()).toBe("web");
  });
});
