import { readFile } from "node:fs/promises";

export async function mariaConfig() {
  const local = await readFile(new URL("./data/mariadb.json", import.meta.url), "utf8")
    .then(text => JSON.parse(text.replace(/^\uFEFF/, "")))
    .catch(error => {
      if (error.code !== "ENOENT") throw error;
      return {};
    });
  return {
    host: process.env.DB_HOST || local.host || "127.0.0.1",
    port: Number(process.env.DB_PORT || local.port || 3306),
    database: process.env.DB_NAME || local.database || "smartpath_ai",
    user: process.env.DB_USER || local.user || "smartpath_app",
    password: process.env.DB_PASSWORD ?? local.password ?? "",
    ...(process.env.DB_SSL === "true" ? { ssl: { rejectUnauthorized: true, verifyIdentity: true } } : {}),
    connectTimeout: 5000
  };
}

export function sqliteQueries(db) {
  return {
    all: (sql, ...params) => db.prepare(sql).all(...params),
    get: (sql, ...params) => db.prepare(sql).get(...params),
    run: (sql, ...params) => db.prepare(sql).run(...params),
    register: (...params) => db.prepare("INSERT OR IGNORE INTO accounts (identifier, salt, hash) VALUES (?, ?, ?)").run(...params),
    close: () => db.close()
  };
}

export async function mariaQueries() {
  const { default: mysql } = await import("mysql2/promise");
  const pool = mysql.createPool({ ...await mariaConfig(), connectionLimit: 5, charset: "utf8mb4" });
  const execute = async (sql, params) => (await pool.execute(sql, params))[0];
  try {
    for (const table of ["accounts", "sessions", "records"]) await pool.query("SELECT 1 FROM " + table + " LIMIT 1");
  } catch (error) {
    await pool.end();
    throw error;
  }
  const run = async (sql, ...params) => {
    const result = await execute(sql, params);
    return { changes: result.affectedRows, lastInsertRowid: result.insertId };
  };
  return {
    all: (sql, ...params) => execute(sql, params),
    get: async (sql, ...params) => (await execute(sql, params))[0],
    run,
    async register(...params) {
      try {
        return await run("INSERT INTO accounts (identifier, salt, hash) VALUES (?, ?, ?)", ...params);
      } catch (error) {
        if (error.code === "ER_DUP_ENTRY") return { changes: 0 };
        throw error;
      }
    },
    close: () => pool.end()
  };
}
