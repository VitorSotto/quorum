use tauri::State;

use crate::db::Database;
use crate::models::{Absence, BackupPayloadV1, GradeVariable, Semester, Subject};

#[tauri::command]
pub fn list_semesters(db: State<'_, Database>) -> Result<Vec<Semester>, String> {
    db.list_semesters()
}

#[tauri::command]
pub fn save_semester(db: State<'_, Database>, semester: Semester) -> Result<(), String> {
    db.save_semester(semester)
}

#[tauri::command]
pub fn set_active_semester(db: State<'_, Database>, semester_id: String) -> Result<(), String> {
    db.set_active_semester(&semester_id)
}

#[tauri::command]
pub fn delete_semester(db: State<'_, Database>, semester_id: String) -> Result<(), String> {
    db.delete_semester(&semester_id)
}

#[tauri::command]
pub fn list_subjects_by_semester(
    db: State<'_, Database>,
    semester_id: String,
) -> Result<Vec<Subject>, String> {
    db.list_subjects_by_semester(&semester_id)
}

#[tauri::command]
pub fn get_subject(db: State<'_, Database>, subject_id: String) -> Result<Option<Subject>, String> {
    db.get_subject(&subject_id)
}

#[tauri::command]
pub fn save_subject(db: State<'_, Database>, subject: Subject) -> Result<(), String> {
    db.save_subject(subject)
}

#[tauri::command]
pub fn delete_subject(db: State<'_, Database>, subject_id: String) -> Result<(), String> {
    db.delete_subject(&subject_id)
}

#[tauri::command]
pub fn list_absences_by_subject(
    db: State<'_, Database>,
    subject_id: String,
) -> Result<Vec<Absence>, String> {
    db.list_absences_by_subject(&subject_id)
}

#[tauri::command]
pub fn save_absence(db: State<'_, Database>, absence: Absence) -> Result<(), String> {
    db.save_absence(absence)
}

#[tauri::command]
pub fn delete_absence(db: State<'_, Database>, absence_id: String) -> Result<(), String> {
    db.delete_absence(&absence_id)
}

#[tauri::command]
pub fn list_grade_variables_by_subject(
    db: State<'_, Database>,
    subject_id: String,
) -> Result<Vec<GradeVariable>, String> {
    db.list_grade_variables_by_subject(&subject_id)
}

#[tauri::command]
pub fn save_grade_variable(
    db: State<'_, Database>,
    variable: GradeVariable,
) -> Result<(), String> {
    db.save_grade_variable(variable)
}

#[tauri::command]
pub fn delete_grade_variable(db: State<'_, Database>, variable_id: String) -> Result<(), String> {
    db.delete_grade_variable(&variable_id)
}

#[tauri::command]
pub fn export_all(db: State<'_, Database>) -> Result<BackupPayloadV1, String> {
    db.export_all()
}

#[tauri::command]
pub fn import_all(db: State<'_, Database>, payload: BackupPayloadV1) -> Result<(), String> {
    db.import_all(payload)
}

#[tauri::command]
pub fn clear_all(db: State<'_, Database>) -> Result<(), String> {
    db.clear_all()
}
