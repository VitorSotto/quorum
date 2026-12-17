use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension, TransactionBehavior};
use std::path::Path;
use std::sync::Mutex;

use crate::models::{
    Absence, BackupData, BackupPayloadV1, ClassMeeting, GradeVariable, Holiday, Semester, Subject,
};

pub struct Database {
    conn: Mutex<Connection>,
}

const SCHEMA_SQL: &str = r#"
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS semesters (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    start_date TEXT,
    end_date TEXT,
    is_active INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS semester_holidays (
    semester_id TEXT NOT NULL,
    date TEXT NOT NULL,
    name TEXT NOT NULL,
    source TEXT NOT NULL,
    PRIMARY KEY (semester_id, date),
    FOREIGN KEY (semester_id) REFERENCES semesters(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS subjects (
    id TEXT PRIMARY KEY,
    semester_id TEXT NOT NULL,
    name TEXT NOT NULL,
    code TEXT,
    workload_mode TEXT NOT NULL,
    total_hours REAL NOT NULL,
    hours_per_class REAL NOT NULL,
    min_attendance_pct REAL NOT NULL,
    passing_grade REAL NOT NULL,
    grading_mode TEXT NOT NULL,
    formula TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (semester_id) REFERENCES semesters(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_subjects_semester ON subjects(semester_id);

CREATE TABLE IF NOT EXISTS subject_schedule (
    subject_id TEXT NOT NULL,
    weekday INTEGER NOT NULL,
    classes_count INTEGER NOT NULL,
    PRIMARY KEY (subject_id, weekday),
    FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS absences (
    id TEXT PRIMARY KEY,
    subject_id TEXT NOT NULL,
    date TEXT NOT NULL,
    classes_missed INTEGER NOT NULL,
    note TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_absences_subject ON absences(subject_id);

CREATE TABLE IF NOT EXISTS grade_variables (
    id TEXT PRIMARY KEY,
    subject_id TEXT NOT NULL,
    name TEXT NOT NULL,
    label TEXT NOT NULL,
    max_grade REAL NOT NULL,
    weight REAL NOT NULL,
    score REAL,
    sort_order INTEGER NOT NULL,
    FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_grade_variables_subject ON grade_variables(subject_id);
"#;

impl Database {
    pub fn open<P: AsRef<Path>>(path: P) -> Result<Self, String> {
        let conn = Connection::open(path).map_err(|e| format!("Failed to open SQLite DB: {e}"))?;
        conn.execute_batch("PRAGMA journal_mode = WAL;")
            .map_err(|e| format!("Failed to enable SQLite WAL mode: {e}"))?;
        Self::init(conn)
    }

    pub fn open_in_memory() -> Result<Self, String> {
        let conn = Connection::open_in_memory()
            .map_err(|e| format!("Failed to open in-memory SQLite DB: {e}"))?;
        Self::init(conn)
    }

    fn init(conn: Connection) -> Result<Self, String> {
        conn.execute_batch("PRAGMA busy_timeout = 5000;")
            .map_err(|e| format!("Failed to set SQLite busy_timeout: {e}"))?;
        conn.execute_batch(SCHEMA_SQL)
            .map_err(|e| format!("Failed to initialize SQLite schema: {e}"))?;
        Ok(Self {
            conn: Mutex::new(conn),
        })
    }

    fn load_holidays(conn: &Connection, semester_id: &str) -> Result<Vec<Holiday>, String> {
        let mut stmt = conn
            .prepare(
                "SELECT date, name, source FROM semester_holidays WHERE semester_id = ?1 ORDER BY date ASC",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([semester_id], |row| {
                Ok(Holiday {
                    date: row.get(0)?,
                    name: row.get(1)?,
                    source: row.get(2)?,
                })
            })
            .map_err(|e| e.to_string())?;
        let mut holidays = Vec::new();
        for item in rows {
            holidays.push(item.map_err(|e| e.to_string())?);
        }
        Ok(holidays)
    }

    fn load_schedule(conn: &Connection, subject_id: &str) -> Result<Vec<ClassMeeting>, String> {
        let mut stmt = conn
            .prepare(
                "SELECT weekday, classes_count FROM subject_schedule WHERE subject_id = ?1 ORDER BY weekday ASC",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([subject_id], |row| {
                Ok(ClassMeeting {
                    weekday: row.get(0)?,
                    classes_count: row.get(1)?,
                })
            })
            .map_err(|e| e.to_string())?;
        let mut meetings = Vec::new();
        for item in rows {
            meetings.push(item.map_err(|e| e.to_string())?);
        }
        Ok(meetings)
    }

    pub fn list_semesters(&self) -> Result<Vec<Semester>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        Self::query_semesters(&conn)
    }

    fn query_semesters(conn: &Connection) -> Result<Vec<Semester>, String> {
        let mut stmt = conn
            .prepare(
                "SELECT id, name, start_date, end_date, is_active, created_at, updated_at FROM semesters ORDER BY created_at ASC",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], |row| {
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, Option<String>>(2)?,
                    row.get::<_, Option<String>>(3)?,
                    row.get::<_, i64>(4)? != 0,
                    row.get::<_, String>(5)?,
                    row.get::<_, String>(6)?,
                ))
            })
            .map_err(|e| e.to_string())?;

        let mut semesters = Vec::new();
        for row in rows {
            let (id, name, start_date, end_date, is_active, created_at, updated_at) =
                row.map_err(|e| e.to_string())?;
            let holidays = Self::load_holidays(conn, &id)?;
            semesters.push(Semester {
                id,
                name,
                start_date,
                end_date,
                holidays,
                is_active,
                created_at,
                updated_at,
            });
        }
        Ok(semesters)
    }

    pub fn save_semester(&self, semester: Semester) -> Result<(), String> {
        let mut conn = self.conn.lock().map_err(|e| e.to_string())?;
        let tx = conn
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(|e| e.to_string())?;
        if semester.is_active {
            tx.execute(
                "UPDATE semesters SET is_active = 0 WHERE id != ?1",
                [&semester.id],
            )
            .map_err(|e| e.to_string())?;
        }
        Self::upsert_semester_tx(&tx, &semester)?;
        tx.commit().map_err(|e| e.to_string())
    }

    fn upsert_semester_tx(tx: &rusqlite::Transaction<'_>, semester: &Semester) -> Result<(), String> {
        tx.execute(
            r#"
            INSERT INTO semesters (id, name, start_date, end_date, is_active, created_at, updated_at)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
            ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                start_date = excluded.start_date,
                end_date = excluded.end_date,
                is_active = excluded.is_active,
                updated_at = excluded.updated_at
            "#,
            params![
                semester.id,
                semester.name,
                semester.start_date,
                semester.end_date,
                if semester.is_active { 1 } else { 0 },
                semester.created_at,
                semester.updated_at,
            ],
        )
        .map_err(|e| e.to_string())?;

        tx.execute(
            "DELETE FROM semester_holidays WHERE semester_id = ?1",
            [&semester.id],
        )
        .map_err(|e| e.to_string())?;

        for h in &semester.holidays {
            tx.execute(
                "INSERT INTO semester_holidays (semester_id, date, name, source) VALUES (?1, ?2, ?3, ?4)",
                params![semester.id, h.date, h.name, h.source],
            )
            .map_err(|e| e.to_string())?;
        }
        Ok(())
    }

    pub fn set_active_semester(&self, semester_id: &str) -> Result<(), String> {
        let mut conn = self.conn.lock().map_err(|e| e.to_string())?;
        let tx = conn
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(|e| e.to_string())?;
        let exists: bool = tx
            .query_row(
                "SELECT 1 FROM semesters WHERE id = ?1",
                [semester_id],
                |_| Ok(true),
            )
            .optional()
            .map_err(|e| e.to_string())?
            .unwrap_or(false);
        if !exists {
            return Ok(());
        }
        tx.execute("UPDATE semesters SET is_active = 0", [])
            .map_err(|e| e.to_string())?;
        tx.execute(
            "UPDATE semesters SET is_active = 1 WHERE id = ?1",
            [semester_id],
        )
        .map_err(|e| e.to_string())?;
        tx.commit().map_err(|e| e.to_string())
    }

    pub fn delete_semester(&self, semester_id: &str) -> Result<(), String> {
        let mut conn = self.conn.lock().map_err(|e| e.to_string())?;
        let tx = conn
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(|e| e.to_string())?;

        let was_active: bool = tx
            .query_row(
                "SELECT is_active FROM semesters WHERE id = ?1",
                [semester_id],
                |row| Ok(row.get::<_, i64>(0)? != 0),
            )
            .optional()
            .map_err(|e| e.to_string())?
            .unwrap_or(false);

        tx.execute("DELETE FROM semesters WHERE id = ?1", [semester_id])
            .map_err(|e| e.to_string())?;

        if was_active {
            let next_id: Option<String> = tx
                .query_row(
                    "SELECT id FROM semesters ORDER BY created_at DESC LIMIT 1",
                    [],
                    |row| row.get(0),
                )
                .optional()
                .map_err(|e| e.to_string())?;

            if let Some(id) = next_id {
                tx.execute("UPDATE semesters SET is_active = 1 WHERE id = ?1", [id])
                    .map_err(|e| e.to_string())?;
            }
        }

        tx.commit().map_err(|e| e.to_string())
    }

    pub fn list_subjects_by_semester(&self, semester_id: &str) -> Result<Vec<Subject>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        Self::query_subjects(&conn, Some(semester_id))
    }

    fn query_subjects(conn: &Connection, semester_id: Option<&str>) -> Result<Vec<Subject>, String> {
        let sql = match semester_id {
            Some(_) => {
                "SELECT id, semester_id, name, code, workload_mode, total_hours, hours_per_class, min_attendance_pct, passing_grade, grading_mode, formula, created_at, updated_at FROM subjects WHERE semester_id = ?1 ORDER BY name COLLATE NOCASE ASC"
            }
            None => {
                "SELECT id, semester_id, name, code, workload_mode, total_hours, hours_per_class, min_attendance_pct, passing_grade, grading_mode, formula, created_at, updated_at FROM subjects ORDER BY name COLLATE NOCASE ASC"
            }
        };

        let mut stmt = conn.prepare(sql).map_err(|e| e.to_string())?;
        let map_row = |row: &rusqlite::Row<'_>| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, Option<String>>(3)?,
                row.get::<_, String>(4)?,
                row.get::<_, f64>(5)?,
                row.get::<_, f64>(6)?,
                row.get::<_, f64>(7)?,
                row.get::<_, f64>(8)?,
                row.get::<_, String>(9)?,
                row.get::<_, Option<String>>(10)?,
                row.get::<_, String>(11)?,
                row.get::<_, String>(12)?,
            ))
        };

        let raw_rows: Vec<_> = match semester_id {
            Some(sid) => stmt
                .query_map([sid], map_row)
                .map_err(|e| e.to_string())?
                .collect::<Result<Vec<_>, _>>()
                .map_err(|e| e.to_string())?,
            None => stmt
                .query_map([], map_row)
                .map_err(|e| e.to_string())?
                .collect::<Result<Vec<_>, _>>()
                .map_err(|e| e.to_string())?,
        };

        let mut subjects = Vec::with_capacity(raw_rows.len());
        for (
            id,
            semester_id,
            name,
            code,
            workload_mode,
            total_hours,
            hours_per_class,
            min_attendance_pct,
            passing_grade,
            grading_mode,
            formula,
            created_at,
            updated_at,
        ) in raw_rows
        {
            let schedule = Self::load_schedule(conn, &id)?;
            subjects.push(Subject {
                id,
                semester_id,
                name,
                code,
                workload_mode,
                total_hours,
                hours_per_class,
                schedule,
                min_attendance_pct,
                passing_grade,
                grading_mode,
                formula,
                created_at,
                updated_at,
            });
        }
        Ok(subjects)
    }

    pub fn get_subject(&self, subject_id: &str) -> Result<Option<Subject>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        let raw = conn
            .query_row(
                "SELECT id, semester_id, name, code, workload_mode, total_hours, hours_per_class, min_attendance_pct, passing_grade, grading_mode, formula, created_at, updated_at FROM subjects WHERE id = ?1",
                [subject_id],
                |row| {
                    Ok((
                        row.get::<_, String>(0)?,
                        row.get::<_, String>(1)?,
                        row.get::<_, String>(2)?,
                        row.get::<_, Option<String>>(3)?,
                        row.get::<_, String>(4)?,
                        row.get::<_, f64>(5)?,
                        row.get::<_, f64>(6)?,
                        row.get::<_, f64>(7)?,
                        row.get::<_, f64>(8)?,
                        row.get::<_, String>(9)?,
                        row.get::<_, Option<String>>(10)?,
                        row.get::<_, String>(11)?,
                        row.get::<_, String>(12)?,
                    ))
                },
            )
            .optional()
            .map_err(|e| e.to_string())?;

        match raw {
            None => Ok(None),
            Some((
                id,
                semester_id,
                name,
                code,
                workload_mode,
                total_hours,
                hours_per_class,
                min_attendance_pct,
                passing_grade,
                grading_mode,
                formula,
                created_at,
                updated_at,
            )) => {
                let schedule = Self::load_schedule(&conn, &id)?;
                Ok(Some(Subject {
                    id,
                    semester_id,
                    name,
                    code,
                    workload_mode,
                    total_hours,
                    hours_per_class,
                    schedule,
                    min_attendance_pct,
                    passing_grade,
                    grading_mode,
                    formula,
                    created_at,
                    updated_at,
                }))
            }
        }
    }

    pub fn save_subject(&self, subject: Subject) -> Result<(), String> {
        let mut conn = self.conn.lock().map_err(|e| e.to_string())?;
        let tx = conn
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(|e| e.to_string())?;
        Self::upsert_subject_tx(&tx, &subject)?;
        tx.commit().map_err(|e| e.to_string())
    }

    fn upsert_subject_tx(tx: &rusqlite::Transaction<'_>, subject: &Subject) -> Result<(), String> {
        tx.execute(
            r#"
            INSERT INTO subjects (
                id, semester_id, name, code, workload_mode, total_hours, hours_per_class,
                min_attendance_pct, passing_grade, grading_mode, formula, created_at, updated_at
            )
            VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)
            ON CONFLICT(id) DO UPDATE SET
                semester_id = excluded.semester_id,
                name = excluded.name,
                code = excluded.code,
                workload_mode = excluded.workload_mode,
                total_hours = excluded.total_hours,
                hours_per_class = excluded.hours_per_class,
                min_attendance_pct = excluded.min_attendance_pct,
                passing_grade = excluded.passing_grade,
                grading_mode = excluded.grading_mode,
                formula = excluded.formula,
                updated_at = excluded.updated_at
            "#,
            params![
                subject.id,
                subject.semester_id,
                subject.name,
                subject.code,
                subject.workload_mode,
                subject.total_hours,
                subject.hours_per_class,
                subject.min_attendance_pct,
                subject.passing_grade,
                subject.grading_mode,
                subject.formula,
                subject.created_at,
                subject.updated_at,
            ],
        )
        .map_err(|e| e.to_string())?;

        tx.execute(
            "DELETE FROM subject_schedule WHERE subject_id = ?1",
            [&subject.id],
        )
        .map_err(|e| e.to_string())?;

        for m in &subject.schedule {
            tx.execute(
                "INSERT INTO subject_schedule (subject_id, weekday, classes_count) VALUES (?1, ?2, ?3)",
                params![subject.id, m.weekday, m.classes_count],
            )
            .map_err(|e| e.to_string())?;
        }
        Ok(())
    }

    pub fn delete_subject(&self, subject_id: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM subjects WHERE id = ?1", [subject_id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn list_absences_by_subject(&self, subject_id: &str) -> Result<Vec<Absence>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        Self::query_absences(&conn, Some(subject_id))
    }

    fn query_absences(conn: &Connection, subject_id: Option<&str>) -> Result<Vec<Absence>, String> {
        let sql = match subject_id {
            Some(_) => {
                "SELECT id, subject_id, date, classes_missed, note, created_at FROM absences WHERE subject_id = ?1 ORDER BY date DESC"
            }
            None => {
                "SELECT id, subject_id, date, classes_missed, note, created_at FROM absences ORDER BY date DESC"
            }
        };
        let mut stmt = conn.prepare(sql).map_err(|e| e.to_string())?;
        let map_row = |row: &rusqlite::Row<'_>| {
            Ok(Absence {
                id: row.get(0)?,
                subject_id: row.get(1)?,
                date: row.get(2)?,
                classes_missed: row.get(3)?,
                note: row.get(4)?,
                created_at: row.get(5)?,
            })
        };

        match subject_id {
            Some(sid) => stmt
                .query_map([sid], map_row)
                .map_err(|e| e.to_string())?
                .collect::<Result<Vec<_>, _>>()
                .map_err(|e| e.to_string()),
            None => stmt
                .query_map([], map_row)
                .map_err(|e| e.to_string())?
                .collect::<Result<Vec<_>, _>>()
                .map_err(|e| e.to_string()),
        }
    }

    pub fn save_absence(&self, absence: Absence) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        Self::upsert_absence_conn(&conn, &absence)
    }

    fn upsert_absence_conn(conn: &Connection, absence: &Absence) -> Result<(), String> {
        conn.execute(
            r#"
            INSERT INTO absences (id, subject_id, date, classes_missed, note, created_at)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6)
            ON CONFLICT(id) DO UPDATE SET
                subject_id = excluded.subject_id,
                date = excluded.date,
                classes_missed = excluded.classes_missed,
                note = excluded.note
            "#,
            params![
                absence.id,
                absence.subject_id,
                absence.date,
                absence.classes_missed,
                absence.note,
                absence.created_at,
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn delete_absence(&self, absence_id: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM absences WHERE id = ?1", [absence_id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn list_grade_variables_by_subject(
        &self,
        subject_id: &str,
    ) -> Result<Vec<GradeVariable>, String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        Self::query_grade_variables(&conn, Some(subject_id))
    }

    fn query_grade_variables(
        conn: &Connection,
        subject_id: Option<&str>,
    ) -> Result<Vec<GradeVariable>, String> {
        let sql = match subject_id {
            Some(_) => {
                "SELECT id, subject_id, name, label, max_grade, weight, score, sort_order FROM grade_variables WHERE subject_id = ?1 ORDER BY sort_order ASC"
            }
            None => {
                "SELECT id, subject_id, name, label, max_grade, weight, score, sort_order FROM grade_variables ORDER BY sort_order ASC"
            }
        };
        let mut stmt = conn.prepare(sql).map_err(|e| e.to_string())?;
        let map_row = |row: &rusqlite::Row<'_>| {
            Ok(GradeVariable {
                id: row.get(0)?,
                subject_id: row.get(1)?,
                name: row.get(2)?,
                label: row.get(3)?,
                max_grade: row.get(4)?,
                weight: row.get(5)?,
                score: row.get(6)?,
                sort_order: row.get(7)?,
            })
        };

        match subject_id {
            Some(sid) => stmt
                .query_map([sid], map_row)
                .map_err(|e| e.to_string())?
                .collect::<Result<Vec<_>, _>>()
                .map_err(|e| e.to_string()),
            None => stmt
                .query_map([], map_row)
                .map_err(|e| e.to_string())?
                .collect::<Result<Vec<_>, _>>()
                .map_err(|e| e.to_string()),
        }
    }

    pub fn save_grade_variable(&self, variable: GradeVariable) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        Self::upsert_grade_variable_conn(&conn, &variable)
    }

    fn upsert_grade_variable_conn(
        conn: &Connection,
        variable: &GradeVariable,
    ) -> Result<(), String> {
        conn.execute(
            r#"
            INSERT INTO grade_variables (id, subject_id, name, label, max_grade, weight, score, sort_order)
            VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
            ON CONFLICT(id) DO UPDATE SET
                subject_id = excluded.subject_id,
                name = excluded.name,
                label = excluded.label,
                max_grade = excluded.max_grade,
                weight = excluded.weight,
                score = excluded.score,
                sort_order = excluded.sort_order
            "#,
            params![
                variable.id,
                variable.subject_id,
                variable.name,
                variable.label,
                variable.max_grade,
                variable.weight,
                variable.score,
                variable.sort_order,
            ],
        )
        .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn delete_grade_variable(&self, variable_id: &str) -> Result<(), String> {
        let conn = self.conn.lock().map_err(|e| e.to_string())?;
        conn.execute("DELETE FROM grade_variables WHERE id = ?1", [variable_id])
            .map_err(|e| e.to_string())?;
        Ok(())
    }

    pub fn export_all(&self) -> Result<BackupPayloadV1, String> {
        let mut conn = self.conn.lock().map_err(|e| e.to_string())?;
        let tx = conn
            .transaction_with_behavior(TransactionBehavior::Deferred)
            .map_err(|e| e.to_string())?;
        let semesters = Self::query_semesters(&tx)?;
        let subjects = Self::query_subjects(&tx, None)?;
        let absences = Self::query_absences(&tx, None)?;
        let grade_variables = Self::query_grade_variables(&tx, None)?;
        tx.commit().map_err(|e| e.to_string())?;

        Ok(BackupPayloadV1 {
            schema_version: 1,
            exported_at: Utc::now().to_rfc3339(),
            app: "quorum".to_string(),
            data: BackupData {
                semesters,
                subjects,
                absences,
                grade_variables,
            },
        })
    }

    pub fn import_all(&self, payload: BackupPayloadV1) -> Result<(), String> {
        if payload.schema_version != 1 || payload.app != "quorum" {
            return Err("Schema de backup incompatível.".to_string());
        }

        let mut conn = self.conn.lock().map_err(|e| e.to_string())?;
        let tx = conn
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(|e| e.to_string())?;

        tx.execute("DELETE FROM semesters", [])
            .map_err(|e| e.to_string())?;

        for sem in &payload.data.semesters {
            Self::upsert_semester_tx(&tx, sem)?;
        }
        for sub in &payload.data.subjects {
            Self::upsert_subject_tx(&tx, sub)?;
        }
        for abs in &payload.data.absences {
            Self::upsert_absence_conn(&tx, abs)?;
        }
        for gv in &payload.data.grade_variables {
            Self::upsert_grade_variable_conn(&tx, gv)?;
        }

        tx.commit().map_err(|e| e.to_string())
    }

    pub fn clear_all(&self) -> Result<(), String> {
        let mut conn = self.conn.lock().map_err(|e| e.to_string())?;
        let tx = conn
            .transaction_with_behavior(TransactionBehavior::Immediate)
            .map_err(|e| e.to_string())?;
        tx.execute("DELETE FROM semesters", [])
            .map_err(|e| e.to_string())?;
        tx.commit().map_err(|e| e.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_semester(id: &str, name: &str, is_active: bool) -> Semester {
        Semester {
            id: id.to_string(),
            name: name.to_string(),
            start_date: Some("2026-08-03".to_string()),
            end_date: Some("2026-12-05".to_string()),
            holidays: vec![
                Holiday {
                    date: "2026-09-07".to_string(),
                    name: "Independência".to_string(),
                    source: "national".to_string(),
                },
                Holiday {
                    date: "2026-10-13".to_string(),
                    name: "Recesso".to_string(),
                    source: "custom".to_string(),
                },
            ],
            is_active,
            created_at: format!("2026-08-01T00:00:0{}Z", if is_active { 1 } else { 2 }),
            updated_at: "2026-08-01T00:00:01Z".to_string(),
        }
    }

    fn sample_subject(id: &str, semester_id: &str) -> Subject {
        Subject {
            id: id.to_string(),
            semester_id: semester_id.to_string(),
            name: "IA Generativa".to_string(),
            code: Some("1004767".to_string()),
            workload_mode: "calendar".to_string(),
            total_hours: 64.0,
            hours_per_class: 2.0,
            schedule: vec![
                ClassMeeting {
                    weekday: 1,
                    classes_count: 1,
                },
                ClassMeeting {
                    weekday: 3,
                    classes_count: 2,
                },
            ],
            min_attendance_pct: 75.0,
            passing_grade: 6.0,
            grading_mode: "formula".to_string(),
            formula: Some("0.4 * max(P1, SUB) + 0.6 * P2".to_string()),
            created_at: "2026-08-01T00:00:01Z".to_string(),
            updated_at: "2026-08-01T00:00:01Z".to_string(),
        }
    }

    #[test]
    fn crud_round_trip_preserves_holidays_schedule_absences_and_variables() {
        let db = Database::open_in_memory().unwrap();
        let sem = sample_semester("sem-1", "2026/2", true);
        db.save_semester(sem.clone()).unwrap();
        assert_eq!(db.list_semesters().unwrap(), vec![sem]);

        let sub = sample_subject("sub-1", "sem-1");
        db.save_subject(sub.clone()).unwrap();
        assert_eq!(db.get_subject("sub-1").unwrap(), Some(sub.clone()));
        assert_eq!(db.list_subjects_by_semester("sem-1").unwrap(), vec![sub]);

        let abs = Absence {
            id: "abs-1".to_string(),
            subject_id: "sub-1".to_string(),
            date: "2026-08-19".to_string(),
            classes_missed: 2,
            note: Some("Consulta".to_string()),
            created_at: "2026-08-19T12:00:00Z".to_string(),
        };
        db.save_absence(abs.clone()).unwrap();
        assert_eq!(db.list_absences_by_subject("sub-1").unwrap(), vec![abs]);

        let gv = GradeVariable {
            id: "var-1".to_string(),
            subject_id: "sub-1".to_string(),
            name: "P1".to_string(),
            label: "Prova 1".to_string(),
            max_grade: 10.0,
            weight: 4.0,
            score: Some(7.5),
            sort_order: 0,
        };
        db.save_grade_variable(gv.clone()).unwrap();
        assert_eq!(db.list_grade_variables_by_subject("sub-1").unwrap(), vec![gv]);

        db.delete_absence("abs-1").unwrap();
        assert!(db.list_absences_by_subject("sub-1").unwrap().is_empty());
        db.delete_grade_variable("var-1").unwrap();
        assert!(db.list_grade_variables_by_subject("sub-1").unwrap().is_empty());
    }

    #[test]
    fn set_active_semester_keeps_only_one_active() {
        let db = Database::open_in_memory().unwrap();
        db.save_semester(sample_semester("sem-1", "2026/1", true)).unwrap();
        db.save_semester(sample_semester("sem-2", "2026/2", false)).unwrap();

        db.set_active_semester("sem-2").unwrap();
        let list = db.list_semesters().unwrap();
        assert!(!list.iter().find(|s| s.id == "sem-1").unwrap().is_active);
        assert!(list.iter().find(|s| s.id == "sem-2").unwrap().is_active);

        // Unknown ID must preserve existing active semester
        db.set_active_semester("non-existent-id").unwrap();
        let after_unknown = db.list_semesters().unwrap();
        assert!(after_unknown.iter().find(|s| s.id == "sem-2").unwrap().is_active);

        // Saving a new semester with is_active=true clears previous active atomically
        db.save_semester(sample_semester("sem-3", "2027/1", true)).unwrap();
        let active_ids: Vec<_> = db
            .list_semesters()
            .unwrap()
            .into_iter()
            .filter(|s| s.is_active)
            .map(|s| s.id)
            .collect();
        assert_eq!(active_ids, vec!["sem-3".to_string()]);
    }

    #[test]
    fn cascade_delete_removes_children_without_orphans_and_promotes_remaining_semester() {
        let db = Database::open_in_memory().unwrap();
        db.save_semester(sample_semester("sem-1", "2026/2", true)).unwrap();
        db.save_semester(sample_semester("sem-2", "2027/1", false)).unwrap();
        db.save_subject(sample_subject("sub-1", "sem-1")).unwrap();
        db.save_absence(Absence {
            id: "abs-1".to_string(),
            subject_id: "sub-1".to_string(),
            date: "2026-08-19".to_string(),
            classes_missed: 1,
            note: None,
            created_at: "2026-08-19T12:00:00Z".to_string(),
        })
        .unwrap();
        db.save_grade_variable(GradeVariable {
            id: "var-1".to_string(),
            subject_id: "sub-1".to_string(),
            name: "P1".to_string(),
            label: "Prova 1".to_string(),
            max_grade: 10.0,
            weight: 1.0,
            score: None,
            sort_order: 0,
        })
        .unwrap();

        db.delete_semester("sem-1").unwrap();

        let exported = db.export_all().unwrap();
        assert_eq!(exported.data.semesters.len(), 1);
        assert_eq!(exported.data.semesters[0].id, "sem-2");
        assert!(exported.data.semesters[0].is_active);
        assert!(exported.data.subjects.is_empty());
        assert!(exported.data.absences.is_empty());
        assert!(exported.data.grade_variables.is_empty());

        // Also check child tables directly for zero orphans
        let conn = db.conn.lock().unwrap();
        let holiday_orphans: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM semester_holidays WHERE semester_id = 'sem-1'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        let schedule_orphans: i64 = conn
            .query_row("SELECT COUNT(*) FROM subject_schedule", [], |r| r.get(0))
            .unwrap();
        assert_eq!(holiday_orphans, 0);
        assert_eq!(schedule_orphans, 0);
    }

    #[test]
    fn import_all_rolls_back_atomically_on_foreign_key_violation() {
        let db = Database::open_in_memory().unwrap();
        db.save_semester(sample_semester("sem-1", "2026/2", true)).unwrap();
        db.save_subject(sample_subject("sub-1", "sem-1")).unwrap();

        let broken_payload = BackupPayloadV1 {
            schema_version: 1,
            exported_at: "2026-09-01T00:00:00Z".to_string(),
            app: "quorum".to_string(),
            data: BackupData {
                semesters: vec![sample_semester("sem-new", "2027/1", true)],
                subjects: vec![sample_subject("sub-orphan", "missing-semester")],
                absences: vec![],
                grade_variables: vec![],
            },
        };

        let result = db.import_all(broken_payload);
        assert!(result.is_err());

        // Previous database state must be 100% preserved by transaction rollback
        let exported = db.export_all().unwrap();
        assert_eq!(exported.data.semesters.len(), 1);
        assert_eq!(exported.data.semesters[0].id, "sem-1");
        assert_eq!(exported.data.subjects.len(), 1);
        assert_eq!(exported.data.subjects[0].id, "sub-1");
    }

    #[test]
    fn export_clear_and_import_round_trip() {
        let db = Database::open_in_memory().unwrap();
        db.save_semester(sample_semester("sem-1", "2026/2", true)).unwrap();
        db.save_subject(sample_subject("sub-1", "sem-1")).unwrap();

        let exported = db.export_all().unwrap();
        db.clear_all().unwrap();
        assert!(db.list_semesters().unwrap().is_empty());

        db.import_all(exported.clone()).unwrap();
        let re_exported = db.export_all().unwrap();
        assert_eq!(re_exported.data, exported.data);
    }

    #[test]
    fn pragmas_enable_foreign_keys_and_busy_timeout() {
        let db = Database::open_in_memory().unwrap();
        let conn = db.conn.lock().unwrap();
        let fk: i64 = conn
            .query_row("PRAGMA foreign_keys;", [], |r| r.get(0))
            .unwrap();
        let busy_timeout: i64 = conn
            .query_row("PRAGMA busy_timeout;", [], |r| r.get(0))
            .unwrap();
        assert_eq!(fk, 1);
        assert_eq!(busy_timeout, 5000);
    }
}
