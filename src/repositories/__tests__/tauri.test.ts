import { describe, expect, it, vi } from "vitest";
import { createDemoSeed } from "../../core/seed";
import type { BackupPayloadV1, Semester, Subject } from "../../core/types";
import { createTauriSqliteRepository } from "../tauri";

describe("TauriSqliteRepository", () => {
  it("delegates CRUD methods to the matching Rust Tauri command names and camelCase payloads", async () => {
    const invoke = vi.fn().mockResolvedValue([]);
    const repo = createTauriSqliteRepository(invoke);

    await repo.listSemesters();
    expect(invoke).toHaveBeenLastCalledWith("list_semesters");

    const sem: Semester = {
      id: "sem-1",
      name: "2026/2",
      startDate: "2026-08-03",
      endDate: "2026-12-05",
      holidays: [],
      isActive: true,
      createdAt: "2026-08-01T00:00:00.000Z",
      updatedAt: "2026-08-01T00:00:00.000Z",
    };
    await repo.saveSemester(sem);
    expect(invoke).toHaveBeenLastCalledWith("save_semester", { semester: sem });

    await repo.setActiveSemester("sem-1");
    expect(invoke).toHaveBeenLastCalledWith("set_active_semester", {
      semesterId: "sem-1",
    });

    await repo.deleteSemester("sem-1");
    expect(invoke).toHaveBeenLastCalledWith("delete_semester", {
      semesterId: "sem-1",
    });

    const sub: Subject = {
      id: "sub-1",
      semesterId: "sem-1",
      name: "IA",
      workloadMode: "manual",
      totalHours: 60,
      hoursPerClass: 2,
      schedule: [],
      minAttendancePct: 75,
      passingGrade: 6,
      gradingMode: "guided_arithmetic",
      createdAt: "2026-08-01T00:00:00.000Z",
      updatedAt: "2026-08-01T00:00:00.000Z",
    };
    await repo.saveSubject(sub);
    expect(invoke).toHaveBeenLastCalledWith("save_subject", { subject: sub });

    await repo.listSubjectsBySemester("sem-1");
    expect(invoke).toHaveBeenLastCalledWith("list_subjects_by_semester", {
      semesterId: "sem-1",
    });

    await repo.getSubject("sub-1");
    expect(invoke).toHaveBeenLastCalledWith("get_subject", {
      subjectId: "sub-1",
    });

    await repo.deleteSubject("sub-1");
    expect(invoke).toHaveBeenLastCalledWith("delete_subject", {
      subjectId: "sub-1",
    });

    await repo.listAbsencesBySubject("sub-1");
    expect(invoke).toHaveBeenLastCalledWith("list_absences_by_subject", {
      subjectId: "sub-1",
    });

    await repo.listGradeVariablesBySubject("sub-1");
    expect(invoke).toHaveBeenLastCalledWith("list_grade_variables_by_subject", {
      subjectId: "sub-1",
    });

    await repo.exportAll();
    expect(invoke).toHaveBeenLastCalledWith("export_all");

    await repo.clearAll();
    expect(invoke).toHaveBeenLastCalledWith("clear_all");
  });

  it("pre-validates backup payload before invoking Rust import_all", async () => {
    const invoke = vi.fn().mockResolvedValue(undefined);
    const repo = createTauriSqliteRepository(invoke);

    const seed = createDemoSeed();
    await repo.importAll(seed);
    expect(invoke).toHaveBeenCalledWith("import_all", { payload: seed });

    invoke.mockClear();
    const broken: BackupPayloadV1 = {
      ...seed,
      data: {
        ...seed.data,
        subjects: [{ ...seed.data.subjects[0], semesterId: "missing" }],
      },
    };
    await expect(repo.importAll(broken)).rejects.toThrow();
    expect(invoke).not.toHaveBeenCalled();
  });
});
