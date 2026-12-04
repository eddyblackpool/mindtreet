import test from "node:test";
import assert from "node:assert/strict";
import { DELETE, POST } from "../app/api/session/route";
import { SESSION_COOKIE, PROJECT_VIEW_COOKIE } from "../lib/access";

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

test("legacy username credentials cannot create a session", async () => {
  process.env.ADMIN_PASSWORD = "legacy-password";
  try {
    const response = await POST(new Request("http://localhost/api/session", {
      method: "POST", headers: { origin: "http://localhost", "Content-Type": "application/json" },
      body: JSON.stringify({ username: "admin", password: "legacy-password" }),
    }));
    assert.equal(response.status, 410);
    assert.equal(response.headers.get("set-cookie"), null);
  } finally { delete process.env.ADMIN_PASSWORD; }
});
