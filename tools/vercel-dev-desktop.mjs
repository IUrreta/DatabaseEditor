// Runs `vercel dev` (frontend + /api functions) with the desktop build of the frontend.
// Used by `npm run desktop:dev:api` as Tauri's beforeDevCommand, so the desktop window can
// call /api/... (news, Patreon login) the same way the web version does in development.
import { spawn } from "node:child_process";

const port = process.env.VERCEL_DEV_PORT || "8000";
const child = spawn("vercel", ["dev", "--listen", port], {
    // Keep vercel's stdin open: Tauri starts this script without one, and vercel dev stops
    // when its input closes.
    stdio: ["pipe", "inherit", "inherit"],
    shell: true, // vercel is a .cmd shim on Windows
    env: { ...process.env, DBEDITOR_TARGET: "desktop" }, // read by dev-server.js
});

child.on("exit", (code) => process.exit(code ?? 0));
for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => child.kill(signal));
}
