// The desktop app (Tauri) serves the editor from its own origin and calls these functions
// cross-origin, authenticating with a bearer token instead of the auth cookie.
const DESKTOP_ORIGINS = new Set([
    "http://tauri.localhost",  // Windows
    "https://tauri.localhost",
    "tauri://localhost",       // macOS / Linux
]);

/**
 * Adds CORS headers for the desktop app's origin and answers preflight requests.
 * @returns {boolean} true when the request was a preflight and has been answered
 */
export function handleCors(req, res) {
    const origin = req.headers?.origin;
    if (origin && DESKTOP_ORIGINS.has(origin)) {
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Vary", "Origin");
        res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        res.setHeader("Access-Control-Max-Age", "86400");
    }
    if (req.method === "OPTIONS") {
        res.status(204).end();
        return true;
    }
    return false;
}
