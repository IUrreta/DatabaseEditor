// Desktop app: footer indicator of whether the editor's online services (Patreon login,
// generated news) can be reached. The web version is online by definition.
import { isDesktop } from "../platform/index.js";
import { apiFetch } from "../platform/api.js";

const CHECK_EVERY_MS = 30000;
const TIMEOUT_MS = 5000;

const statusDiv = document.getElementById("connectionStatus");
const label = statusDiv?.querySelector(".connection-label");

let checking = false;

function show(state) {
    statusDiv.classList.remove("checking", "online", "offline");
    statusDiv.classList.add(state);
    if (state === "online") {
        label.textContent = "Connected";
        statusDiv.title = "Patreon login and generated news are available";
    } else if (state === "offline") {
        label.textContent = "Offline";
        statusDiv.title = "No connection: Patreon login and generated news need internet. Editing saves works offline.";
    } else {
        label.textContent = "Connecting";
        statusDiv.title = "";
    }
}

async function check() {
    if (checking) return;
    if (!navigator.onLine) {
        show("offline");
        return;
    }
    checking = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
        const res = await apiFetch("/api/ping", { cache: "no-store", signal: controller.signal });
        show(navigator.onLine && res.ok ? "online" : "offline");
    } catch {
        show("offline");
    } finally {
        clearTimeout(timer);
        checking = false;
    }
}

if (isDesktop && statusDiv) {
    statusDiv.classList.remove("d-none");
    check();
    setInterval(check, CHECK_EVERY_MS);
    window.addEventListener("online", check);
    window.addEventListener("offline", () => show("offline"));
    window.addEventListener("focus", check);
}
