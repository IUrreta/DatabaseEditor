// Small seam between the web build and the desktop (Tauri) build.
// The web build keeps its current behaviour; the desktop module registers
// its own implementations at startup (see src/js/desktop/desktopApp.js).
import { saveAs } from "file-saver";

export const isDesktop = typeof IS_DESKTOP !== "undefined" && IS_DESKTOP;

let saveExporter = null;
let externalOpener = null;
let currentSaveSource = null;
let saveDirty = false;

/**
 * Registers a function that stores an exported save. It receives (bytes, filename, source)
 * and returns "saved" or "cancelled" when it handled the save, or false to fall back to a
 * browser download.
 */
export function registerSaveExporter(fn) {
    saveExporter = fn;
}

/** @returns {Promise<"saved"|"cancelled"|"downloaded">} */
export async function deliverExportedSave(bytes, filename) {
    if (saveExporter) {
        const result = await saveExporter(bytes, filename, currentSaveSource);
        if (result) return result;
    }
    saveAs(new Blob([bytes], { type: "application/binary" }), filename);
    return "downloaded";
}

/** Where the open save came from: { path } for saves opened from disk, null for uploads. */
export function setCurrentSaveSource(source) {
    currentSaveSource = source || null;
}

export function getCurrentSaveSource() {
    return currentSaveSource;
}

/** The open save has edits that have not been written/downloaded yet. */
export function markSaveDirty() {
    saveDirty = true;
}

export function markSaveClean() {
    saveDirty = false;
}

export function isSaveDirty() {
    return saveDirty;
}

export function registerExternalOpener(fn) {
    externalOpener = fn;
}

export function openExternal(url) {
    if (externalOpener) return externalOpener(url);
    window.open(url, "_blank", "noopener");
}
