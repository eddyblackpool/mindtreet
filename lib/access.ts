import { createHmac, timingSafeEqual } from "node:crypto";
export type AccessRole = "editor" | "viewer";
export const SESSION_COOKIE = "mind-tree-session";
const WEEK = 60 * 60 * 24 * 7;
function keyFor(role: AccessRole) {
  return role === "editor"
    ? process.env.EDITOR_ACCESS_KEY
    : process.env.VIEWER_ACCESS_KEY;
}
function signingKey(role: AccessRole) {
  const key = keyFor(role);
  if (key && key.length >= 32) return key;
  if (role === "viewer") return undefined;
  if (
    process.env.VERCEL &&
    !process.env.SESSION_SECRET &&
    !process.env.ADMIN_PASSWORD
  )
    return undefined;
  return createHmac(
    "sha256",
    process.env.SESSION_SECRET || process.env.ADMIN_PASSWORD || "1234",
  )
    .update("mind-tree-admin-session")
    .digest("hex");
}
function equal(a: string, b: string) {
  const x = Buffer.from(a),
    y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
export function roleForKey(key: string): AccessRole | null {
  if (!key || key.length > 256) return null;
  for (const role of ["editor", "viewer"] as const) {
    const expected = keyFor(role);
    if (expected && expected.length >= 32 && equal(key, expected)) return role;
  }
  return null;
}
export function roleForCredentials(
  username: unknown,
  password: unknown,
): AccessRole | null {
  if (
    typeof username !== "string" ||
    typeof password !== "string" ||
    username.length > 256 ||
    password.length > 256
  )
    return null;
  if (process.env.VERCEL && !process.env.ADMIN_PASSWORD) return null;
  const validUser = equal(username, process.env.ADMIN_USERNAME || "admin");
  const validPassword = equal(password, process.env.ADMIN_PASSWORD || "1234");
  return validUser && validPassword ? "editor" : null;
}
export function createSession(role: AccessRole, now = Date.now()) {
  const key = signingKey(role);
  if (!key || key.length < 32) throw Error("Access keys are not configured.");
  const payload = `${role}.${Math.floor(now / 1000) + WEEK}`;
  return `${payload}.${createHmac("sha256", key).update(payload).digest("hex")}`;
}
export function sessionRole(
  value: string | undefined,
  now = Date.now(),
): AccessRole | null {
  if (!value || value.length > 200) return null;
  const [role, expires, signature, ...extra] = value.split(".");
  if (
    extra.length ||
    !["editor", "viewer"].includes(role) ||
    !/^\d+$/.test(expires) ||
    !signature ||
    Number(expires) <= Math.floor(now / 1000)
  )
    return null;
  const key = signingKey(role as AccessRole);
  if (!key || key.length < 32) return null;
  const expected = createHmac("sha256", key)
    .update(`${role}.${expires}`)
    .digest("hex");
  return equal(signature, expected) ? (role as AccessRole) : null;
}
export function requestRole(request?: Request) {
  const cookie = request?.headers
    .get("cookie")
    ?.split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
  return sessionRole(cookie);
}
export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const source = new URL(origin);
    const target = new URL(request.url);
    const host = request.headers.get("host") ?? target.host;
    return source.origin === `${target.protocol}//${host}`;
  } catch {
    return false;
  }
}
export function sessionCookie(role: AccessRole) {
  return `${SESSION_COOKIE}=${createSession(role)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${WEEK}${process.env.VERCEL ? "; Secure" : ""}`;
}

export const PROJECT_VIEW_COOKIE = "mind-tree-project-view";
const projectIdPattern = /^(default|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
export function createProjectShare(project: string, now = Date.now()) {
  if (!projectIdPattern.test(project)) throw Error("Invalid project.");
  const key = signingKey("editor");
  if (!key) throw Error("Sharing is not configured.");
  const payload = Buffer.from(JSON.stringify({ project, expires: Math.floor(now / 1000) + 30 * 86400, nonce: crypto.randomUUID() })).toString("base64url");
  return `${payload}.${createHmac("sha256", key).update(`project-share:${payload}`).digest("hex")}`;
}
export function sharedProject(token: string | undefined, now = Date.now()): string | null {
  if (!token || token.length > 600) return null;
  const [payload, signature, extra] = token.split(".");
  const key = signingKey("editor");
  if (!key || !payload || !signature || extra !== undefined) return null;
  const expected = createHmac("sha256", key).update(`project-share:${payload}`).digest("hex");
  if (!equal(signature, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    return typeof data.project === "string" && projectIdPattern.test(data.project) &&
      typeof data.expires === "number" && data.expires > Math.floor(now / 1000) ? data.project : null;
  } catch { return null; }
}
export function requestSharedProject(request: Request) {
  const token = request.headers.get("cookie")?.split(";").map((part) => part.trim())
    .find((part) => part.startsWith(`${PROJECT_VIEW_COOKIE}=`))?.slice(PROJECT_VIEW_COOKIE.length + 1);
  return sharedProject(token);
}
