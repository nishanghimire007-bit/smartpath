import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(scrypt);
const digest = value => createHash("sha256").update(value).digest("hex");
const cookieName = "smartpath_session";

export function localAccounts(db, secureCookies = false) {
  const cookieFlags = "; HttpOnly; SameSite=Strict; Path=/" + (secureCookies ? "; Secure" : "");
  const tokenFrom = req => (req.headers.cookie || "").match(/(?:^|;\s*)smartpath_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  const error = (message, status) => Object.assign(new Error(message), { status });

  return {
    async owner(req) {
      const token = tokenFrom(req);
      if (!token) return "";
      const session = await db.get("SELECT identifier FROM sessions WHERE token = ? AND expires > ?", digest(token), Date.now());
      return session?.identifier || "";
    },
    async signIn(body, register, res) {
      const identifier = typeof body?.identifier === "string" ? body.identifier.trim().toLowerCase() : "";
      const password = typeof body?.password === "string" ? body.password : "";
      if (identifier.length > 100 || !(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier) || /^[a-z0-9][a-z0-9-]{2,31}$/.test(identifier))) {
        throw error("Enter a valid email or student ID.", 400);
      }
      if (password.length < 8 || password.length > 128) throw error("Use a password of 8 to 128 characters.", 400);
      const saved = register ? null : await db.get("SELECT salt, hash FROM accounts WHERE identifier = ?", identifier);
      const salt = saved?.salt || randomBytes(16).toString("hex");
      const hash = await derive(password, salt, 64);
      if (register && !(await db.register(identifier, salt, hash.toString("hex"))).changes) {
        throw error("An account already exists for that identifier.", 409);
      }
      if (!register && (!saved || !timingSafeEqual(hash, Buffer.from(saved.hash, "hex")))) {
        throw error("The identifier or password is incorrect.", 401);
      }

      await db.run("DELETE FROM sessions WHERE expires <= ?", Date.now());
      const token = randomBytes(32).toString("hex");
      const lifetime = body.remember === true ? 30 * 86_400 : 86_400;
      await db.run("INSERT INTO sessions (token, identifier, expires) VALUES (?, ?, ?)", digest(token), identifier, Date.now() + lifetime * 1000);
      res.setHeader("Set-Cookie", cookieName + "=" + token + cookieFlags +
        (body.remember === true ? "; Max-Age=" + lifetime : ""));
      return { identifier };
    },
    async signOut(req, res) {
      const token = tokenFrom(req);
      if (token) await db.run("DELETE FROM sessions WHERE token = ?", digest(token));
      res.setHeader("Set-Cookie", cookieName + "=" + cookieFlags + "; Max-Age=0");
    }
  };
}
