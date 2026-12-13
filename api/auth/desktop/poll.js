import { handleCors } from "../../../lib/cors.js";
import { DESKTOP_STATE_PATTERN, desktopLoginKey } from "../../../lib/authToken.js";
import { redis } from "../../../lib/redis.js";

// The desktop app opens the Patreon login in the system browser with a random `state`, then
// polls here. Once the browser has finished (api/auth/patreon/verify.js), the session token is
// handed over once and deleted.
export default async function handler(req, res) {
    if (handleCors(req, res)) return;
    res.setHeader("Cache-Control", "private, no-store");

    const { state } = req.query;
    if (typeof state !== "string" || !DESKTOP_STATE_PATTERN.test(state)) {
        return res.status(400).json({ error: "Invalid state" });
    }

    try {
        const key = desktopLoginKey(state);
        const token = await redis.getdel(key);
        if (!token) {
            return res.status(200).json({ pending: true });
        }
        return res.status(200).json({ pending: false, token });
    } catch (err) {
        console.error("Desktop login poll error:", err);
        return res.status(500).json({ error: "Internal server error" });
    }
}
