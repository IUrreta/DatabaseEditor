mod saves;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(saves::SavesState::default())
        .invoke_handler(tauri::generate_handler![
            saves::default_save_folders,
            saves::list_saves,
            saves::read_save,
            saves::write_save,
            saves::watch_save_folders,
            saves::is_game_running
        ])
        .run(tauri::generate_context!())
        .expect("error while running DB Editor");
}
