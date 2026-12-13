/** The session JWT: the auth cookie (web) or an `Authorization: Bearer` header (desktop app). */
export function getAuthToken(req) {
    const header = req.headers?.authorization || "";
    if (header.startsWith("Bearer ")) {
        const token = header.slice(7).trim();
        if (token) return token;
    }
    return (req.cookies || {}).auth_token;
}

/** One-time code the desktop app generates to pick up its login (see api/auth/desktop/poll.js). */
export const DESKTOP_STATE_PATTERN = /^desktop_[a-f0-9]{32}$/;

export function desktopLoginKey(state) {
    return `desktop-login:${state}`;
}
