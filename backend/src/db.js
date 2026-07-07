import fs from "node:fs";
import path from "node:path";
import sqlite3 from "sqlite3";
import { open } from "sqlite";
import { CRM_FIELDS } from "./models.js";

let db;

export async function getDb(databasePath) {
  const resolvedPath = path.resolve(databasePath);
  fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });

  if (!db) {
    db = await open({
      filename: resolvedPath,
      driver: sqlite3.Database,
    });
    await db.exec("PRAGMA foreign_keys = ON");
  }

  return db;
}

export async function initDb(databasePath) {
  const database = await getDb(databasePath);
  await database.exec(`
    CREATE TABLE IF NOT EXISTS imports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      filename TEXT NOT NULL,
      total_rows INTEGER NOT NULL,
      total_imported INTEGER NOT NULL DEFAULT 0,
      total_skipped INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      import_id INTEGER NOT NULL,
      source_row_index INTEGER NOT NULL,
      created_at TEXT,
      name TEXT,
      email TEXT,
      country_code TEXT,
      mobile_without_country_code TEXT,
      company TEXT,
      city TEXT,
      state TEXT,
      country TEXT,
      lead_owner TEXT,
      crm_status TEXT,
      crm_note TEXT,
      data_source TEXT,
      possession_time TEXT,
      description TEXT,
      FOREIGN KEY(import_id) REFERENCES imports(id)
    );

    CREATE TABLE IF NOT EXISTS skipped_rows (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      import_id INTEGER NOT NULL,
      source_row_index INTEGER NOT NULL,
      reason TEXT NOT NULL,
      raw_json TEXT NOT NULL,
      FOREIGN KEY(import_id) REFERENCES imports(id)
    );
  `);
}

export async function saveImport(databasePath, { filename, totalRows, records, skipped }) {
  const database = await getDb(databasePath);

  await database.exec("BEGIN TRANSACTION");
  try {
    const result = await database.run(
      `
      INSERT INTO imports (filename, total_rows, total_imported, total_skipped)
      VALUES (?, ?, ?, ?)
      `,
      filename,
      totalRows,
      records.length,
      skipped.length,
    );
    const importId = result.lastID;

    const placeholders = ["import_id", "source_row_index", ...CRM_FIELDS].map(() => "?").join(", ");
    const leadColumns = ["import_id", "source_row_index", ...CRM_FIELDS].join(", ");
    const leadSql = `INSERT INTO leads (${leadColumns}) VALUES (${placeholders})`;

    for (const record of records) {
      await database.run(
        leadSql,
        importId,
        record.source_row_index,
        ...CRM_FIELDS.map((field) => record[field] || ""),
      );
    }

    for (const row of skipped) {
      await database.run(
        `
        INSERT INTO skipped_rows (import_id, source_row_index, reason, raw_json)
        VALUES (?, ?, ?, ?)
        `,
        importId,
        row.source_row_index,
        row.reason,
        JSON.stringify(row.raw || {}),
      );
    }

    await database.exec("COMMIT");
    return importId;
  } catch (error) {
    await database.exec("ROLLBACK");
    throw error;
  }
}
