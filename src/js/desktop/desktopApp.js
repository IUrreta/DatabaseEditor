// Desktop (Tauri) integration. Only bundled in the desktop build (IS_DESKTOP).
//  - Lists the saves found in the F1 Manager save folders and opens them with one click.
//  - Writes edited saves back in place (the native side keeps a backup).
//  - Watches the folders: the list refreshes and the open save reloads when the game saves.
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { open as openDialog, ask } from "@tauri-apps/plugin-dialog";
import { openUrl, revealItemInDir } from "@tauri-apps/plugin-opener";
import { processSaveFile, reloadSaveFile } from "../frontend/dragFile.js";
import { new_update_notifications } from "../frontend/renderer.js";
import {
    registerSaveExporter, registerExternalOpener, getCurrentSaveSource, isSaveDirty
} from "../platform/index.js";

const CUSTOM_FOLDERS_KEY = "desktop.customSaveFolders";
const MAX_LISTED_SAVES = 12;
const GAME_CHECK_INTERVAL_MS = 5000;
const RELOAD_ATTEMPTS = 3;
const RELEASES_API = "https://api.github.com/repos/IUrreta/DatabaseEditor/releases/latest";

let folders = [];          // [{ game, path, exists, custom }]
let saves = [];            // [{ path, name, folder, size, modified }]
let gameRunning = false;
let pendingReload = false; // the game changed the open save while there were unsaved edits
let reloading = false;
let badge = null;

export async function initDesktop() {
    document.body.classList.add("desktop-app");
    adaptLandingTexts();
    interceptExternalLinks();
    registerExternalOpener((url) => openUrl(url));
    registerSaveExporter(writeSaveInPlace);
    createBadge();

    await refreshFolders();
    await refreshSaves();
    await startWatching();
    listen("saves-changed", (event) => onSavesChanged(event.payload?.paths || []));

    document.addEventListener("dbeditor:save-opened", updateBadge);
    pollGameRunning();
    setInterval(pollGameRunning, GAME_CHECK_INTERVAL_MS);
    checkForUpdates();
}

// ---------------------------------------------------------------- landing page

function adaptLandingTexts() {
    const heroTitle = document.querySelector(".hero-title");
    if (heroTitle && heroTitle.firstChild && heroTitle.firstChild.nodeType === Node.TEXT_NODE) {
        heroTitle.firstChild.textContent = "DB Editor";
    }
    const downloadIcon = document.getElementById("downloadSave") || document.querySelector(".download-save-button");
    if (downloadIcon) downloadIcon.title = "Save changes to the game folder";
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
        openUrl(url.href);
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

async function openSave(save) {
    try {
        const file = await readSaveFile(save);
        await processSaveFile(file, { path: save.path });
    } catch (e) {
        console.error("[Desktop] Could not open save:", e);
        new_update_notifications(`Could not open ${save.name}: ${e}`, "error");
    }
}

/** Registered as the save exporter: writes the edited save over the file it came from. */
async function writeSaveInPlace(bytes, filename, source) {
    if (!source || !source.path) return false; // uploaded by drag & drop: download as usual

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
    badge = document.createElement("div");
    badge.className = "desktop-live-badge d-none";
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
    document.body.appendChild(badge);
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
    let text = `Following ${name}`;
    let title = "Changes made by the game appear here automatically. Click to go back to your saves.";
    if (reloading) {
        state = "busy";
        text = `Updating ${name}…`;
    } else if (pendingReload) {
        state = "warning";
        text = "Updated in game · click to reload";
        title = "The game saved this career again. Click to reload it (your unsaved edits will be lost).";
    } else if (gameRunning) {
        state = "game";
        text = `Game running · following ${name}`;
        title = "F1 Manager is open: browse freely, but close the game before saving edits or it will overwrite them.";
    }
    badge.dataset.state = state;
    badge.title = title;
    badge.innerHTML = '<span class="desktop-live-dot"></span>';
    badge.appendChild(document.createTextNode(text));
    badge.classList.remove("d-none");
}

// ---------------------------------------------------------------- updates

function compareVersions(a, b) {
    const pa = String(a).replace(/^v/, "").split(/[.-]/).map((n) => parseInt(n, 10) || 0);
    const pb = String(b).replace(/^v/, "").split(/[.-]/).map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
        const diff = (pa[i] || 0) - (pb[i] || 0);
        if (diff !== 0) return diff;
    }
    return 0;
}

async function checkForUpdates() {
    try {
        const response = await fetch(RELEASES_API);
        if (!response.ok) return;
        const release = await response.json();
        if (release?.tag_name && compareVersions(release.tag_name, APP_VERSION) > 0) {
            new_update_notifications(
                `DB Editor ${release.tag_name} is available. <a href="${release.html_url}" target="_blank">Download it</a>`,
                "success"
            );
        }
    } catch {
        // Offline: nothing to do.
    }
}
