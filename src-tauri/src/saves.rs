//! Save file access for the desktop app: locating the game's save folders,
//! listing, reading and writing `.sav` files (with backups), and watching the
//! folders so the UI can refresh when the game writes a save.

use serde::Serialize;
use std::collections::HashMap;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use notify_debouncer_mini::notify::RecursiveMode;
use notify_debouncer_mini::{new_debouncer, DebounceEventResult, DebouncedEventBatch, Debouncer};
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{AppHandle, Emitter, Manager, State};

/// Games whose save folders we look for, as (game year, folder name under %LOCALAPPDATA%).
const KNOWN_GAMES: [(&str, &str); 3] = [("24", "F1Manager24"), ("23", "F1Manager23"), ("22", "F1Manager22")];
const BACKUP_DIR_NAME: &str = "DBEditorBackups";
const BACKUPS_TO_KEEP: usize = 10;
/// How long a file must stay unchanged before we report it (the game may write in chunks).
const WATCH_DEBOUNCE: Duration = Duration::from_millis(1500);

#[derive(Default)]
pub struct SavesState {
    watcher: Mutex<Option<Debouncer<notify_debouncer_mini::notify::RecommendedWatcher>>>,
    /// Files we wrote ourselves: path -> (modified time, size), so the watcher can ignore them.
    own_writes: Mutex<HashMap<PathBuf, (u128, u64)>>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveFolder {
    game: String,
    path: String,
    exists: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveEntry {
    path: String,
    name: String,
    folder: String,
    size: u64,
    /// Milliseconds since the Unix epoch.
    modified: u128,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WriteResult {
    path: String,
    backup_path: Option<String>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct SavesChanged {
    paths: Vec<String>,
}

fn is_save_file(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|e| e.eq_ignore_ascii_case("sav"))
        .unwrap_or(false)
}

fn ensure_save_path(path: &Path) -> Result<(), String> {
    if !is_save_file(path) {
        return Err("Only .sav files can be opened or written".into());
    }
    Ok(())
}

fn modified_millis(meta: &fs::Metadata) -> u128 {
    meta.modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis())
        .unwrap_or(0)
}

fn file_stamp(path: &Path) -> Option<(u128, u64)> {
    fs::metadata(path).ok().map(|m| (modified_millis(&m), m.len()))
}

/// The save folders of every F1 Manager game, whether or not they exist on this machine.
#[tauri::command]
pub fn default_save_folders(app: AppHandle) -> Result<Vec<SaveFolder>, String> {
    let local = app.path().local_data_dir().map_err(|e| e.to_string())?;
    Ok(KNOWN_GAMES
        .iter()
        .map(|(game, folder)| {
            let path = local.join(folder).join("Saved").join("SaveGames");
            SaveFolder {
                game: game.to_string(),
                exists: path.is_dir(),
                path: path.to_string_lossy().into_owned(),
            }
        })
        .collect())
}

/// Lists the `.sav` files directly inside each folder, newest first.
#[tauri::command]
pub fn list_saves(folders: Vec<String>) -> Vec<SaveEntry> {
    let mut saves = Vec::new();
    for folder in folders {
        let Ok(entries) = fs::read_dir(&folder) else { continue };
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_file() || !is_save_file(&path) {
                continue;
            }
            let Ok(meta) = entry.metadata() else { continue };
            saves.push(SaveEntry {
                name: path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default(),
                path: path.to_string_lossy().into_owned(),
                folder: folder.clone(),
                size: meta.len(),
                modified: modified_millis(&meta),
            });
        }
    }
    saves.sort_by(|a, b| b.modified.cmp(&a.modified));
    saves
}

/// Returns the raw bytes of a save. Waits until the file size is stable so a save
/// the game is still writing is not read half-way.
#[tauri::command]
pub async fn read_save(path: String) -> Result<Response, String> {
    let path = PathBuf::from(path);
    ensure_save_path(&path)?;
    let mut last = file_stamp(&path).ok_or("Save file not found")?;
    for _ in 0..10 {
        std::thread::sleep(Duration::from_millis(300));
        let now = file_stamp(&path).ok_or("Save file not found")?;
        if now == last {
            break;
        }
        last = now;
    }
    let bytes = fs::read(&path).map_err(|e| format!("Could not read the save: {e}"))?;
    Ok(Response::new(bytes))
}

fn backup_save(path: &Path) -> Result<Option<PathBuf>, String> {
    if !path.exists() {
        return Ok(None);
    }
    let dir = path.parent().ok_or("Invalid save path")?.join(BACKUP_DIR_NAME);
    fs::create_dir_all(&dir).map_err(|e| format!("Could not create the backup folder: {e}"))?;
    let stem = path.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_else(|| "save".into());
    let stamp = chrono::Local::now().format("%Y%m%d-%H%M%S");
    // ".bak" so the game never lists backups as saves.
    let backup = dir.join(format!("{stem}_{stamp}.sav.bak"));
    fs::copy(path, &backup).map_err(|e| format!("Could not back up the save: {e}"))?;

    // Keep only the most recent backups of this save.
    let prefix = format!("{stem}_");
    let mut existing: Vec<(SystemTime, PathBuf)> = fs::read_dir(&dir)
        .map(|entries| {
            entries
                .flatten()
                .filter(|e| {
                    let name = e.file_name().to_string_lossy().into_owned();
                    name.starts_with(&prefix) && name.ends_with(".sav.bak")
                })
                .filter_map(|e| Some((e.metadata().ok()?.modified().ok()?, e.path())))
                .collect()
        })
        .unwrap_or_default();
    // Copies can inherit the original save's modification time. Always keep this backup.
    existing.sort_by_key(|(modified, path)| (path != &backup, std::cmp::Reverse(*modified)));
    for (_, old) in existing.into_iter().skip(BACKUPS_TO_KEEP) {
        let _ = fs::remove_file(old);
    }
    Ok(Some(backup))
}

/// Writes a save in place: backs up the current file, writes to a temporary file
/// and renames it over the original so a failure never leaves a broken save.
/// The bytes are the raw request body; the target path is in the `path` header (URI-encoded).
#[tauri::command]
pub fn write_save(request: Request<'_>, state: State<'_, SavesState>) -> Result<WriteResult, String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("Expected the save bytes as the request body".into());
    };
    let encoded = request
        .headers()
        .get("path")
        .and_then(|v| v.to_str().ok())
        .ok_or("Missing target path")?;
    let path = PathBuf::from(percent_decode(encoded)?);
    ensure_save_path(&path)?;
    if bytes.len() < 16 || &bytes[0..4] != b"GVAS" {
        return Err("Refusing to write: the data is not an F1 Manager save".into());
    }
    let parent = path.parent().filter(|p| p.is_dir()).ok_or("The save folder does not exist")?;

    let backup = backup_save(&path)?;

    let tmp = parent.join(format!(
        "{}.dbeditor-tmp",
        path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default()
    ));
    {
        let mut file = fs::File::create(&tmp).map_err(|e| format!("Could not write the save: {e}"))?;
        file.write_all(bytes).map_err(|e| format!("Could not write the save: {e}"))?;
        file.sync_all().map_err(|e| format!("Could not write the save: {e}"))?;
    }
    fs::rename(&tmp, &path).map_err(|e| {
        let _ = fs::remove_file(&tmp);
        format!("Could not replace the save (is the game holding it open?): {e}")
    })?;

    if let Some(stamp) = file_stamp(&path) {
        state.own_writes.lock().unwrap().insert(path.clone(), stamp);
    }

    Ok(WriteResult {
        path: path.to_string_lossy().into_owned(),
        backup_path: backup.map(|b| b.to_string_lossy().into_owned()),
    })
}

fn percent_decode(input: &str) -> Result<String, String> {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            let hex = std::str::from_utf8(&bytes[i + 1..i + 3]).map_err(|_| "Invalid path encoding")?;
            out.push(u8::from_str_radix(hex, 16).map_err(|_| "Invalid path encoding")?);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(out).map_err(|_| "Invalid path encoding".into())
}

/// Starts watching the given folders (replacing any previous watch). Emits
/// `saves-changed` with the `.sav` files that changed, ignoring our own writes.
#[tauri::command]
pub fn watch_save_folders(app: AppHandle, folders: Vec<String>, state: State<'_, SavesState>) -> Result<(), String> {
    let handle = app.clone();
    let mut debouncer = new_debouncer(WATCH_DEBOUNCE, move |result: DebounceEventResult| {
        let events = match result {
            Ok(DebouncedEventBatch::Events(events)) => events,
            // Events were missed (or a future batch kind): let the UI refresh its list from scratch.
            Ok(_) => {
                let _ = handle.emit("saves-changed", SavesChanged { paths: Vec::new() });
                return;
            }
            Err(_) => return,
        };
        let state = handle.state::<SavesState>();
        let mut own = state.own_writes.lock().unwrap();
        let mut paths: Vec<String> = Vec::new();
        for event in events {
            let path = event.path;
            if !is_save_file(&path) {
                continue;
            }
            if let Some(stamp) = own.get(&path) {
                if file_stamp(&path).as_ref() == Some(stamp) {
                    continue; // this is the file we just wrote
                }
                own.remove(&path);
            }
            let p = path.to_string_lossy().into_owned();
            if !paths.contains(&p) {
                paths.push(p);
            }
        }
        if !paths.is_empty() {
            let _ = handle.emit("saves-changed", SavesChanged { paths });
        }
    })
    .map_err(|e| e.to_string())?;

    for folder in &folders {
        let path = Path::new(folder);
        if path.is_dir() {
            debouncer
                .watcher()
                .watch(path, RecursiveMode::NonRecursive)
                .map_err(|e| format!("Could not watch {folder}: {e}"))?;
        }
    }
    *state.watcher.lock().unwrap() = Some(debouncer);
    Ok(())
}

/// Whether any F1 Manager game process is running (editing while it runs is unsafe:
/// the game keeps the career in memory and overwrites the save on its next save).
#[tauri::command]
pub fn is_game_running() -> bool {
    use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, RefreshKind, System};
    let Ok(mut sys) = System::new_with_specifics(RefreshKind::nothing().with_processes(ProcessRefreshKind::nothing())) else {
        return false;
    };
    sys.refresh_processes_specifics(ProcessesToUpdate::All, true, ProcessRefreshKind::nothing());
    sys.processes().values().any(|p| {
        let name = p.name().to_string_lossy().to_ascii_lowercase();
        name.starts_with("f1manager2")
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_percent_encoded_paths() {
        assert_eq!(
            percent_decode("C%3A%5CUsers%5Cme%5CF1Manager24%5Cautosave.sav").unwrap(),
            "C:\\Users\\me\\F1Manager24\\autosave.sav"
        );
        assert_eq!(percent_decode("a%20b%C3%B1.sav").unwrap(), "a bñ.sav");
        assert!(percent_decode("bad%zz.sav").is_err());
    }

    #[test]
    fn only_sav_files_are_accepted() {
        assert!(is_save_file(Path::new("autosave.sav")));
        assert!(is_save_file(Path::new("X.SAV")));
        assert!(!is_save_file(Path::new("autosave.sav.bak")));
        assert!(!is_save_file(Path::new("steam_autocloud.vdf")));
    }

    #[test]
    fn backups_rotate() {
        let dir = std::env::temp_dir().join(format!("dbeditor-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let save = dir.join("autosave.sav");
        fs::write(&save, b"GVAS....").unwrap();
        let backup_dir = dir.join(BACKUP_DIR_NAME);
        fs::create_dir_all(&backup_dir).unwrap();
        for i in 0..15 {
            fs::write(backup_dir.join(format!("autosave_2020010{i:02}.sav.bak")), b"x").unwrap();
        }
        let backup = backup_save(&save).unwrap().unwrap();
        assert!(backup.exists());
        let count = fs::read_dir(&backup_dir).unwrap().count();
        assert_eq!(count, BACKUPS_TO_KEEP);
        fs::remove_dir_all(&dir).unwrap();
    }
}
