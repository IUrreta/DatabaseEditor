// Desktop (Tauri) integration. Only bundled in the desktop build (IS_DESKTOP).
//  - Lists the saves found in the F1 Manager save folders and opens them with one click.
//  - Writes edited saves back in place (the native side keeps a backup).
//  - Watches the folders: the list refreshes and the open save reloads when the game saves.
import { invoke } from "@tauri-apps/api/core";
import { check } from "@tauri-apps/plugin-updater";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow, UserAttentionType } from "@tauri-apps/api/window";
import { open as openDialog, ask } from "@tauri-apps/plugin-dialog";
import { openUrl, revealItemInDir } from "@tauri-apps/plugin-opener";
import { processSaveFile, reloadSaveFile } from "../frontend/dragFile.js";
import { new_update_notifications } from "../frontend/renderer.js";
import {
    registerSaveExporter, getCurrentSaveSource, isSaveDirty
} from "../platform/index.js";

const CUSTOM_FOLDERS_KEY = "desktop.customSaveFolders";
const MAX_LISTED_SAVES = 12;
const GAME_CHECK_INTERVAL_MS = 5000;
const RELOAD_ATTEMPTS = 3;
let checkingUpdates = false;

let folders = [];          // [{ game, path, exists, custom }]
let saves = [];            // [{ path, name, folder, size, modified }]
let gameRunning = false;
let pendingReload = false; // the game changed the open save while there were unsaved edits
let reloading = false;
let openingSave = false;
let badge = null;

export async function initDesktop() {
    document.body.classList.add("desktop-app");
    adaptLandingTexts();
    interceptExternalLinks();
    registerSaveExporter(writeSaveInPlace);
    document.addEventListener("dbeditor:patreon-login", returnToEditor);
    createBadge();
    document.getElementById("saveFileButton")?.addEventListener("click", selectSaveFile);
    getCurrentWindow().onDragDropEvent(handleSaveDrop).catch(console.error);

    await refreshFolders();
    await refreshSaves();
    await startWatching();
    listen("saves-changed", (event) => onSavesChanged(event.payload?.paths || []));

    document.addEventListener("dbeditor:save-opened", updateBadge);
    pollGameRunning();
    setInterval(pollGameRunning, GAME_CHECK_INTERVAL_MS);
    checkForUpdates();
    window.addEventListener("online", checkForUpdates);
    setInterval(checkForUpdates, 6 * 60 * 60 * 1000);
}

async function returnToEditor() {
  const editor = getCurrentWindow();
  try {
    if (await editor.isMinimized()) await editor.unminimize();
    await editor.setFocus();
    if (await editor.isFocused()) return;
  } catch (error) {
    console.warn("[Desktop] Could not focus the editor:", error);
  }
  // Windows can keep the browser in front even when setFocus succeeds.
  await editor.requestUserAttention(UserAttentionType.Informational).catch(console.warn);
}

// ---------------------------------------------------------------- landing page

function adaptLandingTexts() {
    document.querySelector(".hero-platform").textContent = "Desktop";
    const downloadIcon = document.getElementById("downloadSave") || document.querySelector(".download-save-button");
    if (downloadIcon) downloadIcon.title = "Save changes to the original file";
}

function interceptExternalLinks() {
    // Links to websites open in the user's browser instead of inside the app window.
    document.addEventListener("click", (event) => {
        const link = event.target.closest && event.target.closest("a[href]");
        if (!link) return;
        let url;
        try { url = new URL(link.href, window.location.href); } catch { return; }
        if (!/^https?:$/.test(url.protocol) || url.origin === window.location.origin) return;
        event.preventDefault();
        openUrl(url.href).catch(() => {
            new_update_notifications("Could not open the link. Check your default browser.", "warning");
        });
    }, true);
}

async function refreshFolders() {
    let defaults = [];
    try {
        defaults = await invoke("default_save_folders");
    } catch (e) {
        console.error("[Desktop] Could not resolve the save folders:", e);
    }
    const custom = getCustomFolders().map((path) => ({ game: null, path, exists: true, custom: true }));
    folders = [...defaults.filter((f) => f.exists), ...custom];
}

function getCustomFolders() {
    try {
        return JSON.parse(localStorage.getItem(CUSTOM_FOLDERS_KEY) || "[]");
    } catch {
        return [];
    }
}

async function addCustomFolder() {
    const selected = await openDialog({ directory: true, multiple: false, title: "Choose your F1 Manager SaveGames folder" });
    if (!selected) return;
    const custom = getCustomFolders();
    if (!custom.includes(selected)) {
        custom.push(selected);
        localStorage.setItem(CUSTOM_FOLDERS_KEY, JSON.stringify(custom));
    }
    await refreshFolders();
    await refreshSaves();
    await startWatching();
}

async function refreshSaves() {
    try {
        saves = await invoke("list_saves", { folders: folders.map((f) => f.path) });
    } catch (e) {
        console.error("[Desktop] Could not list saves:", e);
        saves = [];
    }
    renderSaveList();
}

function gameOfFolder(folderPath) {
    const folder = folders.find((f) => f.path === folderPath);
    return folder && folder.game ? `F1M${folder.game}` : null;
}

function renderSaveList() {
    const container = document.querySelector(".recents-container");
    const list = document.getElementById("recentsList");
    if (!container || !list) return;
    container.classList.remove("d-none");
    container.classList.add("desktop-saves");

    const label = container.querySelector(".recent-label");
    if (label) label.textContent = "Your saves";

    list.innerHTML = "";
    if (saves.length === 0) {
        const empty = document.createElement("span");
        empty.className = "desktop-saves-empty";
        empty.textContent = folders.length === 0
            ? "No F1 Manager save folder was found on this PC."
            : "No saves found in your save folders yet.";
        list.appendChild(empty);
    }

    saves.slice(0, MAX_LISTED_SAVES).forEach((save) => {
        const item = document.createElement("div");
        item.className = "recent-file";

        const name = document.createElement("span");
        name.className = "file-name";
        name.textContent = save.name;
        name.title = save.path;
        name.addEventListener("click", () => openSave(save));
        item.appendChild(name);

        const game = gameOfFolder(save.folder);
        if (game) {
            const tag = document.createElement("span");
            tag.className = "desktop-game-tag";
            tag.textContent = game;
            item.appendChild(tag);
        }

        const time = document.createElement("span");
        time.className = "last-opened-time desktop-save-time";
        time.textContent = relativeTime(save.modified);
        time.title = new Date(save.modified).toLocaleString();
        item.appendChild(time);

        list.appendChild(item);
    });

    let actions = container.querySelector(".desktop-saves-actions");
    if (!actions) {
        actions = document.createElement("div");
        actions.className = "desktop-saves-actions";
        container.appendChild(actions);
    }
    actions.innerHTML = "";
    actions.appendChild(actionLink("bi-folder-plus", "Add folder", addCustomFolder));
    if (folders.length > 0) {
        actions.appendChild(actionLink("bi-folder2-open", "Open saves folder", () => {
            const target = saves[0]?.path || folders[0].path;
            revealItemInDir(target).catch((e) => console.error(e));
        }));
    }
}

function actionLink(icon, text, onClick) {
    const link = document.createElement("span");
    link.className = "desktop-saves-action";
    link.innerHTML = `<i class="bi ${icon}"></i> `;
    link.appendChild(document.createTextNode(text));
    link.addEventListener("click", onClick);
    return link;
}

function relativeTime(millis) {
    const diff = Math.max(0, Date.now() - millis);
    const minutes = Math.round(diff / 60000);
    if (minutes < 1) return "Just now";
    if (minutes < 60) return `${minutes} min ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours} h ago`;
    const days = Math.round(hours / 24);
    if (days === 1) return "Yesterday";
    return `${days} days ago`;
}

// ---------------------------------------------------------------- open / save

async function readSaveFile(save) {
    const bytes = await invoke("read_save", { path: save.path });
    return new File([bytes], save.name, { lastModified: save.modified });
}

async function selectSaveFile() {
  try {
    const path = await openDialog({
      multiple: false,
      filters: [{ name: "F1 Manager save", extensions: ["sav"] }]
    });
    if (path) openSave({ path });
  } catch (error) {
    new_update_notifications(`Could not select a save: ${error}`, "error");
  }
}

function handleSaveDrop({ payload }) {
  if (payload.type === "over") return;
  const landing = document.getElementById("blockDiv");
  const canOpen = !openingSave && !landing.classList.contains("disappear")
    && !document.getElementById("statusIcon").classList.contains("bi-lock");
  document.body.classList.toggle("drag-active", canOpen && payload.type === "enter");
  if (!canOpen || payload.type !== "drop") return;

  const [path] = payload.paths;
  if (!path) return;
  openSave({ path });
}

async function openSave({ path, name = path.split(/[\\/]/).pop(), modified = Date.now() }) {
    if (openingSave) return;
    openingSave = true;
    try {
        const file = await readSaveFile({ path, name, modified });
        await processSaveFile(file, { path });
    } catch (e) {
        console.error("[Desktop] Could not open save:", e);
        new_update_notifications(`Could not open ${name}: ${e}`, "error");
    } finally {
        openingSave = false;
    }
}

/** Registered as the save exporter: writes the edited save over the file it came from. */
async function writeSaveInPlace(bytes, filename, source) {
    if (!source?.path) return false;

    if (await isGameRunning()) {
        const proceed = await ask(
            "F1 Manager is running. The game keeps your career in memory and will overwrite these changes the next time it saves.\n\n" +
            "Close the game (or quit to the main menu) before saving, then load the save again in the game.\n\nSave anyway?",
            { title: "F1 Manager is running", kind: "warning", okLabel: "Save anyway", cancelLabel: "Cancel" }
        );
        if (!proceed) return "cancelled";
    }

    const result = await invoke("write_save", bytes, { headers: { path: encodeURIComponent(source.path) } });
    pendingReload = false;
    updateBadge();
    new_update_notifications(
        `Saved to ${filename}` + (result?.backupPath ? " (the previous version was backed up in DBEditorBackups)" : ""),
        "success"
    );
    refreshSaves();
    return "saved";
}

// ---------------------------------------------------------------- live updates

async function startWatching() {
    try {
        await invoke("watch_save_folders", { folders: folders.map((f) => f.path) });
    } catch (e) {
        console.error("[Desktop] Could not watch the save folders:", e);
    }
}

async function onSavesChanged(paths) {
    await refreshSaves();
    const source = getCurrentSaveSource();
    if (!source || !paths.includes(source.path)) return;

    if (isSaveDirty()) {
        // Don't throw away the user's edits: let them decide.
        pendingReload = true;
        updateBadge();
        return;
    }
    await reloadOpenSave();
}

async function reloadOpenSave() {
    const source = getCurrentSaveSource();
    if (!source || reloading) return;
    const save = saves.find((s) => s.path === source.path) || { path: source.path, name: source.path.split(/[\\/]/).pop(), modified: Date.now() };

    reloading = true;
    updateBadge();
    try {
        for (let attempt = 1; attempt <= RELOAD_ATTEMPTS; attempt++) {
            try {
                const file = await readSaveFile(save);
                await reloadSaveFile(file, source);
                pendingReload = false;
                new_update_notifications("Save updated from the game", "success");
                return;
            } catch (e) {
                // The game may still be writing the file: wait and try again.
                console.warn(`[Desktop] Reload attempt ${attempt} failed:`, e);
                if (attempt === RELOAD_ATTEMPTS) {
                    new_update_notifications("The save changed in the game but could not be reloaded. Try again in a moment.", "error");
                } else {
                    await new Promise((r) => setTimeout(r, 2000));
                }
            }
        }
    } finally {
        reloading = false;
        updateBadge();
    }
}

async function isGameRunning() {
    try {
        return await invoke("is_game_running");
    } catch {
        return false;
    }
}

async function pollGameRunning() {
    const running = await isGameRunning();
    if (running !== gameRunning) {
        gameRunning = running;
        updateBadge();
    }
}

// ---------------------------------------------------------------- status badge

function createBadge() {
    badge = document.createElement("button");
    badge.type = "button";
    badge.className = "desktop-save-link d-none";
    badge.addEventListener("click", async () => {
        if (pendingReload) {
            const discard = await ask("The game saved a newer version of this career. Reload it and discard your unsaved edits?", {
                title: "Reload save", kind: "warning", okLabel: "Reload", cancelLabel: "Keep my edits"
            });
            if (discard) reloadOpenSave();
            return;
        }
        if (isSaveDirty()) {
            const leave = await ask("You have unsaved edits. Go back to the save list and discard them?", {
                title: "Unsaved edits", kind: "warning", okLabel: "Discard", cancelLabel: "Cancel"
            });
            if (!leave) return;
        }
        window.location.reload();
    });
    document.querySelector(".footer .socials").appendChild(badge);
}

function updateBadge() {
    if (!badge) return;
    const source = getCurrentSaveSource();
    if (!source) {
        badge.classList.add("d-none");
        return;
    }
    const name = source.path.split(/[\\/]/).pop();
    let state = "live";
    let text = name;
    let icon = "bi-folder2-open";
    let title = `${name} refreshes when the game saves. Click to go back to your saves.`;
    if (reloading) {
        state = "busy";
        icon = "bi-arrow-repeat";
        text = `Updating ${name}…`;
        title = "Reloading the save from disk";
    } else if (pendingReload) {
        state = "warning";
        icon = "bi-arrow-clockwise";
        text = "Reload game save";
        title = "The game saved this career again. Click to reload it (your unsaved edits will be lost).";
    } else if (gameRunning) {
        state = "game";
        icon = "bi-controller";
        text = `Game running · ${name}`;
        title = "F1 Manager is open: browse freely, but close the game before saving edits or it will overwrite them.";
    }
    badge.dataset.state = state;
    badge.title = title;
    badge.disabled = reloading;
    badge.innerHTML = `<span class="bi ${icon}" aria-hidden="true"></span><span></span>`;
    badge.lastElementChild.textContent = text;
    badge.classList.remove("d-none");
}

// ---------------------------------------------------------------- updates

async function checkForUpdates() {
  if (checkingUpdates || isSaveDirty() || !navigator.onLine) return;
  checkingUpdates = true;
  let update;
  try {
    update = await check({ timeout: 10000 });
    if (!update || isSaveDirty()) return;

    const accepted = await ask(
      `DB Editor ${update.version} is available. Download it now? The editor will close to install the update.`,
      { title: "DB Editor update", okLabel: "Update now", cancelLabel: "Later" }
    );
    if (!accepted) return;

    new_update_notifications("Downloading DB Editor update...", "success");
    await update.download();
    if (isSaveDirty()) {
      new_update_notifications("Update postponed. Save your changes and reopen DB Editor to update.", "warning");
      return;
    }
    await update.install();
  } catch (error) {
    // Checking can fail offline or before the first signed release is published.
    if (update) new_update_notifications("Update failed. Reopen DB Editor to try again.", "warning");
    console.warn("[Desktop] Updater:", error);
  } finally {
    checkingUpdates = false;
    await update?.close().catch(() => {});
  }
}
