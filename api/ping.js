import { handleCors } from "../lib/cors.js";

// Lets the desktop app tell whether it can reach the editor's online services.
export default function handler(req, res) {
    if (handleCors(req, res)) return;
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({ ok: true });
}
