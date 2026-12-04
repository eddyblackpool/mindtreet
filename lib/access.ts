import { authAccess } from "./auth/access";
import { createHmac, timingSafeEqual } from "node:crypto";
export type AccessRole = "editor" | "viewer";
export const SESSION_COOKIE = "mind-tree-session";
function signingKey() {
  const key = process.env.EDITOR_ACCESS_KEY;
  if (key && key.length >= 32) return key;
  if (process.env.SESSION_SECRET)
    return createHmac("sha256", process.env.SESSION_SECRET).update("mind-tree-admin-session").digest("hex");
  if (process.env.VERCEL) return undefined;
  return createHmac("sha256", "1234").update("mind-tree-admin-session").digest("hex");
}
function equal(a: string, b: string) {
  const x = Buffer.from(a),
    y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
export async function requestRole(request?: Request) {
  return authAccess.role(request);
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
export const PROJECT_VIEW_COOKIE = "mind-tree-project-view";
const projectIdPattern = /^(default|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
export function createProjectShare(project: string, now = Date.now()) {
  if (!projectIdPattern.test(project)) throw Error("Invalid project.");
  const key = signingKey();
  if (!key) throw Error("Sharing is not configured.");
  const payload = Buffer.from(JSON.stringify({ project, expires: Math.floor(now / 1000) + 30 * 86400, nonce: crypto.randomUUID() })).toString("base64url");
  return `${payload}.${createHmac("sha256", key).update(`project-share:${payload}`).digest("hex")}`;
}
export function sharedProject(token: string | undefined, now = Date.now()): string | null {
  if (!token || token.length > 600) return null;
  const [payload, signature, extra] = token.split(".");
  const key = signingKey();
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
