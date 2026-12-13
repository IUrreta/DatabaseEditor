// Schema compatibility layer for older games (F1 Manager 2022 and 2023).
//
// The editor's queries are written against the F1 Manager 2024 schema. Older saves
// store the same data in slightly different tables/columns, so instead of branching
// hundreds of queries we make an older database *look like* a 2024 one:
//
//  - missing columns are added through a TEMP VIEW that shadows the real table
//    (SQLite resolves unqualified names in the temp schema first);
//  - renamed/split tables are exposed as TEMP VIEWs over the real ones;
//  - tables of features the game doesn't have are TEMP TABLEs that start empty.
//
// Writes go through INSTEAD OF triggers to the real tables. Everything lives in the
// TEMP schema, so nothing of this is ever written into the save file. sql.js drops
// the TEMP schema when it exports the database, so call this again after exporting.
//
// Each shim only applies when the database actually lacks what it provides, so the
// same spec works for 2022 and 2023 saves and is a no-op for 2024 saves.

import { COMPAT_SHIMS } from "./compatShims.js";

/** Minimal adapter so the same code runs on sql.js (app) and node:sqlite (tests). */
export function sqlJsAdapter(db) {
    return {
        exec: (sql) => db.exec(sql),
        all: (sql) => {
            const res = db.exec(sql);
            if (!res.length) return [];
            const { columns, values } = res[0];
            return values.map((row) => Object.fromEntries(columns.map((c, i) => [c, row[i]])));
        },
    };
}

function quoteIdent(name) {
    return `"${String(name).replace(/"/g, '""')}"`;
}

// SQLite table and column names are case-insensitive: compare them in lower case.
const lc = (name) => String(name).toLowerCase();

function readSchema(adapter) {
    const tables = new Map();
    const rows = adapter.all(`SELECT name FROM main.sqlite_master WHERE type = 'table'`);
    for (const { name } of rows) {
        const cols = adapter.all(`PRAGMA main.table_info(${quoteIdent(name)})`).map((c) => ({
            name: c.name, pk: c.pk, notnull: c.notnull, dflt: c.dflt_value,
        }));
        tables.set(lc(name), cols);
    }
    return tables;
}

function dropTempObject(adapter, name) {
    const existing = adapter.all(`SELECT type FROM temp.sqlite_master WHERE name = '${name.replace(/'/g, "''")}'`);
    for (const { type } of existing) {
        if (type === "view") adapter.exec(`DROP VIEW temp.${quoteIdent(name)}`);
        if (type === "table") adapter.exec(`DROP TABLE temp.${quoteIdent(name)}`);
    }
}

// Columns omitted in an INSERT arrive as NULL in NEW: fall back to the column's default.
function withDefault(col, expr) {
    return col && col.dflt !== null && col.dflt !== undefined ? `COALESCE(${expr}, ${col.dflt})` : expr;
}

/**
 * Table exists but lacks columns: shadow it with a view that adds them at the end
 * (the order later games use, so `INSERT ... VALUES (...)` with every column works).
 * shim = { table, addColumns: { Col: "SQL expression over alias t" }, keys?,
 *          insertWhen?, writeWhen?, overrides?: { RealCol: { update?, insert? } },
 *          onlyIfColumnCount? (apply only to that exact table layout) }
 * Values written to an added column are dropped unless an override maps them back.
 */
function applyAddColumns(adapter, schema, shim) {
    const realCols = schema.get(lc(shim.table));
    if (!realCols) return null;
    if (shim.onlyIfColumnCount && realCols.length !== shim.onlyIfColumnCount) return null;
    const realNames = new Set(realCols.map((c) => lc(c.name)));
    const missing = Object.entries(shim.addColumns).filter(([col]) => !realNames.has(lc(col)));
    if (missing.length === 0) return null;

    const name = shim.table;
    const q = quoteIdent(name);
    dropTempObject(adapter, name);
    const extra = missing.map(([col, expr]) => `${expr} AS ${quoteIdent(col)}`).join(", ");
    adapter.exec(`CREATE TEMP VIEW ${q} AS SELECT t.*, ${extra} FROM main.${q} AS t`);

    const overrides = shim.overrides || {};
    const keys = shim.keys && shim.keys.every((k) => realNames.has(lc(k))) ? shim.keys : realCols.map((c) => c.name);
    const match = keys.map((k) => `${quoteIdent(k)} IS OLD.${quoteIdent(k)}`).join(" AND ");
    const insertCols = realCols.map((c) => quoteIdent(c.name)).join(", ");
    const insertVals = realCols.map((c) => withDefault(c, overrides[c.name]?.insert || `NEW.${quoteIdent(c.name)}`)).join(", ");
    const sets = realCols.map((c) => `${quoteIdent(c.name)} = ${overrides[c.name]?.update || `NEW.${quoteIdent(c.name)}`}`).join(", ");
    const when = shim.insertWhen ? ` WHEN ${shim.insertWhen}` : "";
    const writeWhen = shim.writeWhen ? ` WHEN ${shim.writeWhen}` : "";

    adapter.exec(`CREATE TEMP TRIGGER ${quoteIdent(`compat_${name}_ins`)} INSTEAD OF INSERT ON ${q}${when}
        BEGIN INSERT INTO main.${q} (${insertCols}) VALUES (${insertVals}); END`);
    adapter.exec(`CREATE TEMP TRIGGER ${quoteIdent(`compat_${name}_upd`)} INSTEAD OF UPDATE ON ${q}${writeWhen}
        BEGIN UPDATE main.${q} SET ${sets} WHERE ${match}; END`);
    adapter.exec(`CREATE TEMP TRIGGER ${quoteIdent(`compat_${name}_del`)} INSTEAD OF DELETE ON ${q}${writeWhen}
        BEGIN DELETE FROM main.${q} WHERE ${match}; END`);
    return `${name}: +${missing.map(([c]) => c).join(", ")}`;
}

/**
 * Table missing but the data exists elsewhere: expose it as a view over the source table.
 * shim = { table, from, columns: { ViewCol: "SQL expr over alias s" },
 *          keys: { ViewCol: "SourceCol" },
 *          writes: { SourceCol: { update?: "expr over NEW/OLD", insert?: "expr over NEW" } },
 *          upsert?, deletes? }
 * A write without expressions copies NEW.<SourceCol> (same name in the view).
 */
function applyMapTable(adapter, schema, shim) {
    if (schema.has(lc(shim.table)) || !schema.has(lc(shim.from))) return null;
    const sourceCols = new Map(schema.get(lc(shim.from)).map((c) => [c.name, c]));
    const name = shim.table;
    const q = quoteIdent(name);
    const src = quoteIdent(shim.from);
    dropTempObject(adapter, name);

    const select = Object.entries(shim.columns)
        .map(([col, expr]) => `${expr} AS ${quoteIdent(col)}`).join(", ");
    adapter.exec(`CREATE TEMP VIEW ${q} AS SELECT ${select} FROM main.${src} AS s${shim.where ? ` WHERE ${shim.where}` : ""}`);

    const keys = Object.entries(shim.keys);
    const match = keys.map(([v, r]) => `${quoteIdent(r)} = OLD.${quoteIdent(v)}`).join(" AND ");
    const writes = Object.entries(shim.writes || {}).filter(([col]) => sourceCols.has(col));
    if (writes.length) {
        const sets = writes.map(([col, w]) => `${quoteIdent(col)} = COALESCE(${w.update || `NEW.${quoteIdent(col)}`}, ${quoteIdent(col)})`).join(", ");
        adapter.exec(`CREATE TEMP TRIGGER ${quoteIdent(`compat_${name}_upd`)} INSTEAD OF UPDATE ON ${q}
            BEGIN UPDATE main.${src} SET ${sets} WHERE ${match}; END`);

        const cols = [...keys.map(([, r]) => r), ...writes.map(([col]) => col)];
        const vals = [
            ...keys.map(([v]) => `NEW.${quoteIdent(v)}`),
            ...writes.map(([col, w]) => withDefault(sourceCols.get(col), w.insert || `NEW.${quoteIdent(col)}`)),
        ];
        const conflict = shim.upsert
            ? ` ON CONFLICT(${keys.map(([, r]) => quoteIdent(r)).join(", ")}) DO UPDATE SET ${writes.map(([col]) => `${quoteIdent(col)} = COALESCE(excluded.${quoteIdent(col)}, ${quoteIdent(col)})`).join(", ")}`
            : "";
        // "WHERE true" keeps SQLite's upsert parser happy with INSERT ... SELECT.
        adapter.exec(`CREATE TEMP TRIGGER ${quoteIdent(`compat_${name}_ins`)} INSTEAD OF INSERT ON ${q}
            BEGIN INSERT INTO main.${src} (${cols.map(quoteIdent).join(", ")}) SELECT ${vals.join(", ")} WHERE true${conflict}; END`);
    }
    if (shim.deletes) {
        adapter.exec(`CREATE TEMP TRIGGER ${quoteIdent(`compat_${name}_del`)} INSTEAD OF DELETE ON ${q}
            BEGIN DELETE FROM main.${src} WHERE ${match}; END`);
    }
    return `${name} <- ${shim.from}`;
}

/** Feature the game doesn't have: an empty TEMP TABLE so queries return nothing. */
function applyEmptyTable(adapter, schema, shim) {
    if (schema.has(lc(shim.table))) return null;
    dropTempObject(adapter, shim.table);
    adapter.exec(`CREATE TEMP TABLE ${quoteIdent(shim.table)} (${shim.columns})`);
    return `${shim.table} (empty)`;
}

/** F1 Manager 2024 added Countries.CountryID; 2022 and 2023 saves don't have it. */
function isCurrentGameSchema(schema) {
    const countries = schema.get("countries");
    return Boolean(countries && countries.some((c) => lc(c.name) === "countryid"));
}

/**
 * Applies every shim the database needs. Returns a list describing what was emulated
 * (empty for an up-to-date 2024 save).
 */
export function applySchemaCompat(adapter, shims = COMPAT_SHIMS) {
    const schema = readSchema(adapter);
    // A 2024 save is what the editor is written for: never touch it, even if some
    // column it never had matches a shim (each shim only targets older layouts).
    if (isCurrentGameSchema(schema)) return [];
    const applied = [];
    for (const shim of shims) {
        let result = null;
        if (shim.addColumns) result = applyAddColumns(adapter, schema, shim);
        else if (shim.from) result = applyMapTable(adapter, schema, shim);
        else if (shim.columns && shim.empty) result = applyEmptyTable(adapter, schema, shim);
        if (result) applied.push(result);
    }
    return applied;
}

/**
 * Names that only exist through the compatibility layer: emulated tables plus the
 * columns the views add. Main-schema triggers must not use any of them.
 */
export function compatProvidedNames(adapter) {
    const names = new Set();
    const temp = adapter.all(`SELECT name, type FROM temp.sqlite_master WHERE type IN ('view', 'table')`);
    for (const { name } of temp) {
        names.add(name);
        const mainCols = new Set(adapter.all(`PRAGMA main.table_info(${quoteIdent(name)})`).map((c) => c.name));
        if (mainCols.size === 0) continue; // whole table is emulated: its name is enough
        for (const c of adapter.all(`PRAGMA temp.table_info(${quoteIdent(name)})`)) {
            if (!mainCols.has(c.name)) names.add(c.name);
        }
    }
    // A table that exists in main (shadowed by a view) is fine to reference.
    for (const { name } of adapter.all(`SELECT name FROM main.sqlite_master WHERE type = 'table'`)) names.delete(name);
    return names;
}

