import type {
  Absence,
  BackupPayloadV1,
  GradeVariable,
  Semester,
  Subject,
} from "../core/types";

export interface QuorumRepository {
  // Semesters
  listSemesters(): Promise<Semester[]>;
  saveSemester(semester: Semester): Promise<void>;
  setActiveSemester(semesterId: string): Promise<void>;
  deleteSemester(semesterId: string): Promise<void>;

  // Subjects
  listSubjectsBySemester(semesterId: string): Promise<Subject[]>;
  getSubject(subjectId: string): Promise<Subject | null>;
  saveSubject(subject: Subject): Promise<void>;
  deleteSubject(subjectId: string): Promise<void>;

  // Absences
  listAbsencesBySubject(subjectId: string): Promise<Absence[]>;
  saveAbsence(absence: Absence): Promise<void>;
  deleteAbsence(absenceId: string): Promise<void>;

  // Grade Variables
  listGradeVariablesBySubject(subjectId: string): Promise<GradeVariable[]>;
  saveGradeVariable(variable: GradeVariable): Promise<void>;
  deleteGradeVariable(variableId: string): Promise<void>;

  // Backup / Seed (atomic operations)
  exportAll(): Promise<BackupPayloadV1>;
  importAll(payload: BackupPayloadV1): Promise<void>;
  clearAll(): Promise<void>;
}
