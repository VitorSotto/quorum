pub mod commands;
pub mod db;
pub mod models;

use db::Database;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .map_err(|e| format!("Could not resolve app data dir: {e}"))?;
            std::fs::create_dir_all(&data_dir)
                .map_err(|e| format!("Could not create app data dir: {e}"))?;
            let db_path = data_dir.join("quorum.sqlite3");
            let database = Database::open(db_path)?;
            app.manage(database);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::list_semesters,
            commands::save_semester,
            commands::set_active_semester,
            commands::delete_semester,
            commands::list_subjects_by_semester,
            commands::get_subject,
            commands::save_subject,
            commands::delete_subject,
            commands::list_absences_by_subject,
            commands::save_absence,
            commands::delete_absence,
            commands::list_grade_variables_by_subject,
            commands::save_grade_variable,
            commands::delete_grade_variable,
            commands::export_all,
            commands::import_all,
            commands::clear_all,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Quorum Tauri application");
}
