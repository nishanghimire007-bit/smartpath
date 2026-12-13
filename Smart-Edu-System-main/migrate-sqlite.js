import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";
import { mariaConfig } from "./database.js";

const source = process.argv[2] || fileURLToPath(new URL("./data/smartpath.sqlite", import.meta.url));
const sqlite = new DatabaseSync(source, { readOnly: true });
let maria;
const copied = {};

async function transfer(table, columns, select, parameters = []) {
  copied[table] = 0;
  for (const row of sqlite.prepare(select).all(...parameters)) {
    const values = columns.map(column => row[column]);
    const [existing] = await maria.execute(
      "SELECT " + columns.join(", ") + " FROM " + table + " WHERE " + columns[0] + " = ? FOR UPDATE", [values[0]]
    );
    if (existing.length) {
      if (columns.some(column => String(existing[0][column]) !== String(row[column]))) {
        throw new Error("A conflicting " + table + " entry exists in MariaDB. No changes were committed.");
      }
      continue;
    }
    await maria.execute(
      "INSERT INTO " + table + " (" + columns.join(", ") + ") VALUES (" + columns.map(() => "?").join(", ") + ")",
      values
    );
    copied[table]++;
  }
}

try {
  maria = await mysql.createConnection(await mariaConfig());
  await maria.beginTransaction();
  const owner = sqlite.prepare("PRAGMA table_info(records)").all().some(column => column.name === "owner") ? "owner" : "'' AS owner";
  await transfer("accounts", ["identifier", "salt", "hash"], "SELECT identifier, salt, hash FROM accounts");
  await transfer("records", ["id", "kind", "summary", "details", "created_at", "owner"],
    "SELECT id, kind, summary, details, created_at, " + owner + " FROM records ORDER BY id");
  await transfer("sessions", ["token", "identifier", "expires"],
    "SELECT token, identifier, expires FROM sessions WHERE expires > ?", [Date.now()]);
  await maria.commit();
  console.log("Imported accounts: %d, records: %d, active sessions: %d.", copied.accounts, copied.records, copied.sessions);
} catch (error) {
  if (maria) await maria.rollback();
  console.error("Migration failed:", error.code || error.message);
  process.exitCode = 1;
} finally {
  sqlite.close();
  if (maria) await maria.end();
}
