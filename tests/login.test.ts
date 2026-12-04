import test from "node:test";
import assert from "node:assert/strict";
import { POST } from "../app/api/session/route";
import { roleForCredentials, sessionRole, SESSION_COOKIE } from "../lib/access";

test("admin login requires valid credentials and issues a signed editor session", async () => {
  const names = ["ADMIN_USERNAME", "ADMIN_PASSWORD", "EDITOR_ACCESS_KEY", "SESSION_SECRET"];
  const previous = names.map((name) => process.env[name]);
  names.forEach((name) => delete process.env[name]);
  const login = (body: unknown, origin = "http://localhost") => POST(new Request("http://localhost/api/session", {
    method: "POST",
    headers: { "Content-Type": "application/json", origin },
    body: JSON.stringify(body),
  }));
  try {
    assert.equal(sessionRole(undefined), null);
    for (const body of [
      { username: "admin", password: "wrong" },
      { username: "other", password: "1234" },
      { username: "admin", password: 1234 },
      {},
    ]) {
      const response = await login(body);
      assert.equal(response.status, 401);
      assert.equal(response.headers.get("set-cookie"), null);
    }
    assert.equal((await login({ username: "admin", password: "1234" }, "http://foreign.example")).status, 403);
    const response = await login({ username: "admin", password: "1234" });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { redirect: "/list" });
    const cookie = response.headers.get("set-cookie")!;
    assert.ok(cookie.includes("HttpOnly"));
    assert.ok(cookie.includes("SameSite=Lax"));
    const token = cookie.split(";")[0].slice(SESSION_COOKIE.length + 1);
    assert.equal(sessionRole(token), "editor");
    assert.equal(sessionRole(`${token}tampered`), null);
    assert.equal(sessionRole(token, Date.now() + 8 * 86400000), null);
    process.env.ADMIN_PASSWORD = "replacement-password";
    assert.equal(roleForCredentials("admin", "1234"), null);
    assert.equal(roleForCredentials("admin", "replacement-password"), "editor");
    assert.equal(sessionRole(token), null);
  } finally {
    names.forEach((name, index) => {
      if (previous[index] === undefined) delete process.env[name];
      else process.env[name] = previous[index];
    });
  }
});
