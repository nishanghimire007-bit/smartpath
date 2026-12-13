import { createServer } from "node:http";
import { mkdir, readFile } from "node:fs/promises";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { createGeminiAdvisor } from "./chat.js";
import { localAccounts } from "./accounts.js";
import { mariaQueries, sqliteQueries } from "./database.js";
import { recommendCareers, splitSkills } from "./career-engine.js";
import { MAX_MARKSHEET_BYTES, validateSubjects } from "./assets/validation.js";

const root = dirname(fileURLToPath(import.meta.url));
const publicFiles = new Set([
  "index.html", "dashboard.html", "study_planner.html", "career_ai.html", "chat.html", "marksheet.html", "login.html", "about.html", "help.html", "privacy.html", "terms.html",
  "assets/css/style.css", "assets/css/tools.css", "assets/css/workspace.css", "assets/workspace.js", "assets/validation.js", "assets/css/figma.css", "assets/css/figma-app.css", "assets/figma-app.js",
  "assets/app-layout.js", "assets/app-shared.js", "assets/marks-display.js",
  "assets/pages/home.js", "assets/pages/career.js", "assets/pages/login.js", "assets/pages/marksheet.js",
  "assets/pages/planner.js", "assets/pages/chat.js", "assets/pages/dashboard.js"
]);
const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml"
};
const marksheetSignatures = new Map([
  ["image/jpeg", Buffer.from("ffd8ff", "hex")],
  ["image/png", Buffer.from("89504e470d0a1a0a", "hex")]
]);

function respond(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(data));
}

function invalid(message, status = 400) {
  return Object.assign(new Error(message), { status });
}

async function readBody(req, limit, limitMessage) {
  if (Number(req.headers["content-length"]) > limit) {
    req.resume();
    throw invalid(limitMessage, 413);
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > limit) {
      req.resume();
      throw invalid(limitMessage, 413);
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}

async function readJson(req) {
  if (req.headers["content-type"]?.split(";")[0].trim() !== "application/json") {
    throw invalid("Send application/json.", 415);
  }
  const bytes = await readBody(req, 32_768, "Request exceeds 32 KB.");
  try {
    return JSON.parse(bytes.toString("utf8"));
  } catch {
    throw invalid("Invalid JSON.");
  }
}

function shortText(value, label, max = 100) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    throw invalid(label + " must contain 1 to " + max + " characters.");
  }
  return value.trim();
}

function careerAnalysis(input) {
  const interest = shortText(input?.interest, "Interest");
  const strength = shortText(input?.strength, "Strongest subject");
  const skills = shortText(input?.skills, "Skills", 400);
  const keywords = splitSkills(skills);
  if (!keywords.length) throw invalid("Enter at least one skill.");
  return {
    interest, strength, skills,
    results: recommendCareers({ interest, strength, skills: keywords })
  };
}

function validateRecord(input) {
  if (input?.kind === "study") {
    let subjects;
    try {
      subjects = validateSubjects(input.subjects);
    } catch (error) {
      throw invalid(error.message);
    }
    const average = Math.round(subjects.reduce((sum, item) => sum + item.marks, 0) / subjects.length * 10) / 10;
    return { kind: "study", summary: subjects.length + " subjects · " + average + "% average", subjects };
  }
  if (input?.kind === "career") {
    const { interest, strength, skills, results } = careerAnalysis(input);
    if (!results.length) throw invalid("Generate at least one supported career match before saving.", 422);
    const matches = results.map(match => match.title);
    return { kind: "career", summary: matches[0], interest, strength, skills, matches };
  }
  throw invalid("Record kind must be study or career.");
}

async function openSqlite(database) {
  if (database !== ":memory:") await mkdir(dirname(resolve(database)), { recursive: true });
  const db = new DatabaseSync(database);
  db.exec(`CREATE TABLE IF NOT EXISTS records (
    id INTEGER PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('study', 'career')),
    summary TEXT NOT NULL,
    details TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  )`);
  if (!db.prepare("PRAGMA table_info(records)").all().some(column => column.name === "owner")) {
    db.exec("ALTER TABLE records ADD COLUMN owner TEXT NOT NULL DEFAULT ''");
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS accounts (identifier TEXT PRIMARY KEY, salt TEXT NOT NULL, hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, identifier TEXT NOT NULL, expires INTEGER NOT NULL);
  `);
  return sqliteQueries(db);
}

export async function createApp({ database, advisor = createGeminiAdvisor(), hosted = false } = {}) {
  const db = database === undefined ? await mariaQueries() : await openSqlite(database);
  const accounts = localAccounts(db, hosted);

  const handler = async (req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    try {
      if (!hosted && !/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/i.test(req.headers.host || "")) {
        return respond(res, 403, { error: "Open SmartPath through localhost or 127.0.0.1." });
      }
      const path = new URL(req.url, "http://localhost").pathname;
      const owner = path.startsWith("/api/") ? await accounts.owner(req) : "";
      if (hosted && !owner && /^(?:\/api\/records(?:\/|$)|\/api\/chat$|\/api\/marksheet\/)/.test(path)) {
        return respond(res, 401, { error: "Sign in to use this feature." });
      }
      if (req.method === "GET" && path === "/api/session") return respond(res, 200, { identifier: owner || null });
      if (req.method === "POST" && (path === "/api/login" || path === "/api/register")) {
        const account = await accounts.signIn(await readJson(req), path === "/api/register", res);
        return respond(res, path === "/api/register" ? 201 : 200, account);
      }
      if (req.method === "POST" && path === "/api/logout") {
        await accounts.signOut(req, res);
        return respond(res, 200, { signedOut: true });
      }
      if (req.method === "GET" && path === "/api/health") {
        await db.get("SELECT 1 AS online");
        return respond(res, 200, { status: "ok", database: database === undefined ? "mariadb" : "sqlite" });
      }
      if (req.method === "GET" && path === "/api/records") {
        const rows = await db.all("SELECT id, kind, summary, details, created_at FROM records WHERE owner = ? ORDER BY id DESC LIMIT 100", owner);
        return respond(res, 200, { records: rows.map(({ details, ...row }) => ({ ...row, details: JSON.parse(details) })) });
      }
      if (req.method === "POST" && path === "/api/career") {
        const { results } = careerAnalysis(await readJson(req));
        return respond(res, 200, { results });
      }
      if (req.method === "POST" && ["/api/marksheet/image", "/api/marksheet/jpeg"].includes(path)) {
        const mimeType = req.headers["content-type"]?.split(";")[0].trim().toLowerCase();
        const signature = marksheetSignatures.get(mimeType);
        if (!signature || (path.endsWith("/jpeg") && mimeType !== "image/jpeg")) {
          throw invalid("Select a JPG, JPEG, or PNG image.", 415);
        }
        const bytes = await readBody(req, MAX_MARKSHEET_BYTES, "The image exceeds 5 MB.");
        if (bytes.length <= signature.length || !bytes.subarray(0, signature.length).equals(signature)) {
          throw invalid("The file contents do not match the selected image format.", 415);
        }
        const controller = new AbortController();
        const abort = () => controller.abort();
        res.once("close", abort);
        try {
          const reply = await advisor({ message: "Extract the subject marks from this marksheet.", image: { mimeType, bytes }, signal: controller.signal });
          if (controller.signal.aborted) return;
          let subjects;
          try {
            subjects = validateSubjects(JSON.parse(reply).subjects);
          } catch {
            throw invalid("No usable subject marks were read. Try a clearer image or enter marks manually.", 422);
          }
          return respond(res, 200, { subjects });
        } finally {
          res.removeListener("close", abort);
        }
      }
      if (req.method === "POST" && path === "/api/records") {
        const record = validateRecord(await readJson(req));
        const { lastInsertRowid } = await db.run(
          "INSERT INTO records (kind, summary, details, owner, created_at) VALUES (?, ?, ?, ?, ?)",
          record.kind, record.summary, JSON.stringify(record), owner, new Date().toISOString()
        );
        return respond(res, 201, { id: Number(lastInsertRowid), record });
      }
      const recordPath = /^\/api\/records\/(\d+)$/.exec(path);
      if (req.method === "GET" && recordPath) {
        const id = Number(recordPath[1]);
        const row = Number.isSafeInteger(id) && await db.get(
          "SELECT id, kind, summary, details, created_at FROM records WHERE id = ? AND owner = ?", id, owner
        );
        if (!row) throw invalid("Record not found.", 404);
        return respond(res, 200, { record: { ...row, details: JSON.parse(row.details) } });
      }
      if (req.method === "DELETE" && recordPath) {
        const id = Number(recordPath[1]);
        if (!Number.isSafeInteger(id) || !(await db.run("DELETE FROM records WHERE id = ? AND owner = ?", id, owner)).changes) {
          throw invalid("Record not found.", 404);
        }
        return respond(res, 200, { deleted: true });
      }
      if (req.method === "POST" && path === "/api/chat") {
        const body = await readJson(req);
        const message = shortText(body?.message, "Message", 1000);
        const previous = body.previous === undefined ? [] : body.previous;
        if (!Array.isArray(previous) || previous.length > 6 || previous.length % 2 !== 0) {
          throw invalid("Send up to three completed chat turns.");
        }
        const context = previous.map((item, index) => {
          const role = index % 2 === 0 ? "user" : "assistant";
          if (item?.role !== role) throw invalid("Chat history must alternate user and assistant messages.");
          return { role, content: shortText(item.content, "Previous message", role === "user" ? 1000 : 1500) };
        });
        let workspace;
        if (body.includeWorkspace === true) {
          const latest = kind => db.get("SELECT details FROM records WHERE kind = ? AND owner = ? ORDER BY id DESC LIMIT 1", kind, owner);
          const [study, career] = await Promise.all([latest("study"), latest("career")]);
          workspace = {
            marks: study ? JSON.parse(study.details).subjects : [],
            careerMatches: career ? JSON.parse(career.details).matches : []
          };
        }
        const controller = new AbortController();
        const abort = () => controller.abort();
        res.once("close", abort);
        try {
          const reply = await advisor({ message, previous: context, workspace, signal: controller.signal });
          if (!controller.signal.aborted) return respond(res, 200, { reply });
        } finally {
          res.removeListener("close", abort);
        }
        return;
      }
      const asset = path === "/" ? "index.html" : path.slice(1);
      if ((req.method === "GET" || req.method === "HEAD") && (publicFiles.has(asset) || /^assets\/figma\/[a-f0-9]+\.(?:png|svg)$/.test(asset))) {
        const bytes = await readFile(join(root, asset)).catch(error => {
          if (error.code === "ENOENT") throw invalid("Asset not found.", 404);
          throw error;
        });
        res.writeHead(200, { "Content-Type": contentTypes[extname(asset)] });
        return res.end(req.method === "HEAD" ? undefined : bytes);
      }
      return respond(res, 404, { error: "Page or endpoint not found." });
    } catch (error) {
      if (res.destroyed) return;
      if (!error.status) console.error(error);
      return respond(res, error.status || 500, { error: error.status ? error.message : "Something went wrong." });
    }
  };

  const server = createServer(handler);
  server.once("close", () => Promise.resolve(db.close()).catch(console.error));
  return { server, handler };
}

if (globalThis.process?.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    process.loadEnvFile(join(root, ".env"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const hosted = process.env.PUBLIC_HOSTING === "true";
  const { server } = await createApp({ hosted });
  const port = Number(process.env.PORT || 3000);
  const host = hosted ? "0.0.0.0" : "127.0.0.1";
  server.listen(port, host, () => console.log("SmartPath AI listening on " + host + ":" + port));
}
