import { applySchemaCompat, sqlJsAdapter, compatProvidedNames } from "./compat/schemaCompat.js";

let db = null;
let metadata = null;
let compatApplied = [];
let compatNames = null;

/**
 * Older games (F1 Manager 2022/2023) are made to look like a 2024 save through TEMP
 * views (see compat/schemaCompat.js). sql.js drops the TEMP schema when it exports,
 * so export() is wrapped to put the compatibility layer back right after.
 */
function installSchemaCompat(database) {
  try {
    compatApplied = applySchemaCompat(sqlJsAdapter(database));
  } catch (err) {
    // Never block loading a save because of the compatibility layer.
    console.error("[compat] could not prepare this save for older-game compatibility:", err);
    compatApplied = [];
  }
  compatNames = compatApplied.length ? compatProvidedNames(sqlJsAdapter(database)) : null;
  if (compatApplied.length) {
    console.info(`[compat] older save, emulating ${compatApplied.length} 2024 tables:`, compatApplied);
    const originalExport = database.export.bind(database);
    database.export = (...args) => {
      const data = originalExport(...args);
      applySchemaCompat(sqlJsAdapter(database));
      return data;
    };
  }
}

export function setDatabase(database, meta) {
  db = database;

  metadata = meta;
  installSchemaCompat(database);
}

/** What the compatibility layer emulates for this save (empty for a 2024 save). */
export function getSchemaCompat() {
  return compatApplied;
}

// Triggers created by the editor are stored in the save and run inside the game, where
// the emulated (TEMP) tables and columns don't exist. Never store one that uses them.
function isUnsafeTriggerForSave(query) {
  if (!compatNames || !/\bCREATE\s+TRIGGER\b/i.test(query)) return false;
  const words = new Set(query.match(/[A-Za-z_][A-Za-z0-9_]*/g));
  const used = [...compatNames].filter((name) => words.has(name));
  if (used.length) {
    console.warn(`[compat] trigger skipped on this older save (uses ${used.join(", ")})`);
    return true;
  }
  return false;
}

export function getDatabase() {
  return db;
}

export function getMetadata() {
  return metadata;
}

export function setMetaData(meta) {
  metadata = meta;
}

/**
 * Ejecuta una consulta SQL y devuelve el resultado según 'type'.
 * @param {string} query - La consulta a ejecutar.
 * @param {Array} [params=[]] - Los parámetros para la consulta.
 * @param {"singleValue"|"singleRow"|"allRows"|"run"} [type="allRows"] - El tipo de resultado.
 * @returns {any} 
 *    - 'singleValue': un único valor (o null).
 *    - 'singleRow': la primera fila (array de valores) o null.
 *    - 'allRows': array de filas (cada fila, array de valores), o [] si no hay ninguna.
 *    - 'run': devuelve true si se ejecutó correctamente.
 */
export function queryDB(query, params = [], type = 'allRows') {
  try {
    const sanitizedParams = Array.isArray(params)
      ? params.map(p => (Array.isArray(p) && p.length === 1 ? p[0] : p))
      : params;

    if (isUnsafeTriggerForSave(query)) {
      return type === 'run' || type === 'exec' ? true : null;
    }

    if (type === 'exec') {
      db.exec(query);
      return true;
    }

    if (type === 'run') {
      db.run(query, sanitizedParams);
      return true;
    }
    
    const stmt = db.prepare(query);
    stmt.bind(sanitizedParams);

    let result = null;

    if (type === 'singleValue') {
      if (stmt.step()) {
        const row = stmt.get();
        result = row[0] ?? null;
      } else {
        result = null;
      }
    } else if (type === 'singleRow') {
      if (stmt.step()) {
        result = stmt.get();
      } else {
        result = null;
      }
    } else {
      // allRows
      result = [];
      while (stmt.step()) {
        result.push(stmt.get());
      }
    }

    stmt.free();
    return result;

  } catch (err) {
    // 💥 AQUÍ cazamos errores de SQL.js, incluyendo binds mal pasados
    const fullErr = new Error(
      `SQL ERROR\nQuery: ${query}\nParams: ${JSON.stringify(params)}\nOriginal: ${err.message}`
    );
    console.error(fullErr);
    throw fullErr;
  }
}

