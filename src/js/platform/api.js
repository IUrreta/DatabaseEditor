// Calls to the editor's online functions (api/ on Vercel).
// Web: same origin, the session is the auth cookie.
// Desktop: the app is served from its own origin (tauri.localhost), so it calls the deployed
// site (API_BASE_URL, set at build time) and sends the session as a bearer token.
import { isDesktop } from "./index.js";

const API_BASE = typeof API_BASE_URL !== "undefined" ? API_BASE_URL : "";
const TOKEN_KEY = "dbeditor.authToken";

/** Absolute origin of the API (used for pages opened in the system browser). */
export function apiOrigin() {
    return API_BASE || window.location.origin;
}

export function getAuthToken() {
    if (!isDesktop) return null;
    try {
        return localStorage.getItem(TOKEN_KEY);
    } catch {
        return null;
    }
}

export function setAuthToken(token) {
    try {
        if (token) localStorage.setItem(TOKEN_KEY, token);
        else localStorage.removeItem(TOKEN_KEY);
    } catch {
        // storage unavailable: the session just won't survive a restart
    }
}

/** fetch() for /api/... paths, adding the desktop app's base URL and token. */
export function apiFetch(path, options = {}) {
    if (!isDesktop) return fetch(path, options);
    const headers = new Headers(options.headers || {});
    const token = getAuthToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
    return fetch(API_BASE + path, { ...options, headers });
}
