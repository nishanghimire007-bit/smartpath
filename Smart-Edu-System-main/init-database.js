import { readFile } from "node:fs/promises";
import mysql from "mysql2/promise";
import { mariaConfig } from "./database.js";

const source = await readFile(new URL("./schema.sql", import.meta.url), "utf8");
const tables = source.split(";").map(statement => statement.trim())
  .filter(statement => statement.startsWith("CREATE TABLE IF NOT EXISTS "));
const connection = await mysql.createConnection(await mariaConfig());
try {
  for (const statement of tables) await connection.query(statement);
  console.log("SmartPath database tables are ready.");
} finally {
  await connection.end();
}
