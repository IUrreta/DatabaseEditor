// Checks how well the editor's SQL fits a save, after the older-game compatibility
// layer (src/js/backend/compat) has been applied. Useful to verify F1 Manager 2022/2023
// saves: it prepares every SQL statement in the backend against the save and lists the
// ones that would still fail. Nothing is written to the save.
//
// Usage: node tools/check-save-compat.mjs <file.sav | file.db>
// Needs Node 22.5+ (node:sqlite).
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { applySchemaCompat } from "../src/js/backend/compat/schemaCompat.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const srcRoot = path.join(root, "src/js");
const input = process.argv[2];
if (!input) {
  console.error("Usage: node tools/check-save-compat.mjs <file.sav | file.db>");
  process.exit(2);
}

/** A .sav holds a zlib stream (preceded by four int32 sizes) whose first part is the main DB. */
function extractMainDb(bytes) {
  for (let i = bytes.indexOf(0x78); i >= 16; i = bytes.indexOf(0x78, i + 1)) {
    let out;
    try { out = zlib.inflateSync(bytes.subarray(i)); } catch { continue; }
    const firstSize = bytes.readInt32LE(i - 12);
    return out.subarray(0, firstSize > 0 && firstSize <= out.length ? firstSize : out.length);
  }
  throw new Error("No database found in this .sav file");
}

const raw = fs.readFileSync(input);
const dbBytes = raw.subarray(0, 16).toString("latin1").startsWith("SQLite format 3") ? raw : extractMainDb(raw);
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "dbeditor-compat-")), "save.db");
fs.writeFileSync(tmp, dbBytes);
const db = new DatabaseSync(tmp);

const applied = applySchemaCompat({ exec: (s) => db.exec(s), all: (s) => db.prepare(s).all() });
console.log(applied.length
  ? `Older save: the compatibility layer emulates ${applied.length} things:\n  ${applied.join("\n  ")}`
  : "F1 Manager 2024 layout: nothing to emulate.");

const stringLiteral = /(`(?:[^`\\]|\\.)*`|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')/gs;
const sqlStart = /^\s*(SELECT|UPDATE|INSERT|DELETE|WITH|REPLACE)\b/i;
const failures = new Map();

function scan(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!["UESaveTool", "compat"].includes(entry.name)) scan(file);
      continue;
    }
    if (!file.endsWith(".js")) continue;
    const src = fs.readFileSync(file, "utf8");
    for (const match of src.matchAll(stringLiteral)) {
      const sql = match[0].slice(1, -1);
      if (!sqlStart.test(sql)) continue;
      try {
        db.prepare("EXPLAIN " + sql.replace(/\$\{[^}]*\}/g, "1"));
      } catch (err) {
        // Fragments of dynamically built SQL don't parse on their own: not interesting here.
        if (/syntax error|incomplete input|unrecognized token/.test(err.message)) continue;
        const line = src.slice(0, match.index).split("\n").length;
        if (!failures.has(err.message)) failures.set(err.message, []);
        failures.get(err.message).push(`${path.relative(root, file)}:${line}`);
      }
    }
  }
}
scan(path.join(srcRoot, "backend"));

// Custom_* tables are created by the editor itself the first time a save is opened.
const relevant = [...failures].filter(([msg]) => !/Custom_/.test(msg));
console.log(relevant.length ? `\n${relevant.length} kinds of statements still fail on this save:` : "\nEvery statement prepares fine.");
for (const [msg, where] of relevant) {
  console.log(`- ${msg} (${where.length}x) ${where.slice(0, 4).join(", ")}${where.length > 4 ? ", ..." : ""}`);
}
console.log("\nSome of these can be expected: code paths only used for 2024 saves, or features the older game lacks.");
fs.rmSync(path.dirname(tmp), { recursive: true, force: true });
