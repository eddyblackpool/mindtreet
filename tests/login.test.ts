import test from "node:test";
import assert from "node:assert/strict";
import { DELETE, POST } from "../app/api/session/route";
import { requestRole, roleForCredentials, sessionRole, SESSION_COOKIE, PROJECT_VIEW_COOKIE } from "../lib/access";

test("sign out clears editor and shared-view cookies and rejects foreign origins", async () => {
  const previous = process.env.VERCEL;
  process.env.VERCEL = "1";
  try {
    const request = (origin: string) => new Request("https://mindtreet.example/api/session", {
      method: "DELETE", headers: { origin },
    });
    const denied = await DELETE(request("https://foreign.example"));
    assert.equal(denied.status, 403);
    assert.equal(denied.headers.get("set-cookie"), null);
    // Signing out also works after a session expires.
    const response = await DELETE(request("https://mindtreet.example"));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { redirect: "/" });
    assert.equal(response.headers.get("cache-control"), "no-store");
    const cookies = response.headers.getSetCookie();
    assert.equal(cookies.length, 2);
    for (const name of [SESSION_COOKIE, PROJECT_VIEW_COOKIE]) {
      const cookie = cookies.find((value) => value.startsWith(`${name}=`));
      assert.ok(cookie);
      assert.match(cookie, /; Path=\//);
      assert.match(cookie, /; Max-Age=0/);
      assert.match(cookie, /; Secure/);
    }
  } finally {
    if (previous === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = previous;
  }
});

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

test("hosted login issues a secure editor session when Neon storage is configured", async () => {
  const names = ["VERCEL", "DATABASE_URL", "ADMIN_USERNAME", "ADMIN_PASSWORD", "EDITOR_ACCESS_KEY", "SESSION_SECRET"];
  const previous = names.map((name) => process.env[name]);
  try {
    process.env.VERCEL = "1";
    // Login must not depend on database availability or use database credentials.
    process.env.DATABASE_URL = "postgresql://unused:unused@unreachable.invalid/neondb";
    process.env.ADMIN_USERNAME = "project-owner";
    process.env.ADMIN_PASSWORD = "test-owner-password";
    process.env.EDITOR_ACCESS_KEY = "test-editor-key-with-at-least-32-characters";
    delete process.env.SESSION_SECRET;
    const login = (password: string) => POST(new Request("https://mindtreet.example/api/session", {
      method: "POST",
      headers: { "Content-Type": "application/json", origin: "https://mindtreet.example" },
      body: JSON.stringify({ username: "project-owner", password }),
    }));
    const denied = await login("wrong-password");
    assert.equal(denied.status, 401);
    assert.equal(denied.headers.get("set-cookie"), null);

    const response = await login("test-owner-password");
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { redirect: "/list" });
    const cookie = response.headers.get("set-cookie")!;
    assert.match(cookie, /; Secure(?:;|$)/);
    assert.match(cookie, /; HttpOnly(?:;|$)/);
    const mapRequest = new Request("https://mindtreet.example/api/map?project=default", {
      headers: { cookie: cookie.split(";")[0] },
    });
    assert.equal(requestRole(mapRequest), "editor");

    delete process.env.ADMIN_PASSWORD;
    assert.equal((await login("1234")).status, 401);
  } finally {
    names.forEach((name, index) => {
      if (previous[index] === undefined) delete process.env[name];
      else process.env[name] = previous[index];
    });
  }
});
