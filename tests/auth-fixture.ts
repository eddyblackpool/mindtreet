import { mock } from "node:test";
import { randomUUID } from "node:crypto";
import { authAccess } from "../lib/auth/access";
import { SESSION_COOKIE, type AccessRole } from "../lib/access";

const sessions = new Map<string, AccessRole>();
export function createSession(role: AccessRole) {
  const token = randomUUID();
  sessions.set(token, role);
  return token;
}
// Storage route tests inject sessions here; real managed auth is checked over HTTP.
mock.method(authAccess, "role", async (request?: Request) => {
  const cookie = request?.headers.get("cookie")?.split(";").map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`))?.slice(SESSION_COOKIE.length + 1);
  return cookie ? sessions.get(cookie) ?? null : null;
});
