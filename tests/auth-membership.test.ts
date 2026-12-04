import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { memberRole, membershipSchema } from "../lib/auth/membership";
import { authAccess } from "../lib/auth/access";

test("legacy environment credentials and cookies cannot authorize a request", async () => {
  const names = ["NEON_AUTH_BASE_URL", "ADMIN_PASSWORD", "EDITOR_ACCESS_KEY"];
  const previous = names.map((name) => process.env[name]);
  try {
    delete process.env.NEON_AUTH_BASE_URL;
    process.env.ADMIN_PASSWORD = "old-password";
    process.env.EDITOR_ACCESS_KEY = "e".repeat(48);
    assert.equal(await authAccess.role(new Request("http://localhost/api/map", {
      headers: { cookie: "mind-tree-session=editor.9999999999.old-signature" },
    })), null);
  } finally {
    names.forEach((name, index) => {
      if (previous[index] === undefined) delete process.env[name];
      else process.env[name] = previous[index];
    });
  }
});

test("only verified Neon accounts with workspace membership can access projects", async () => {
  const pg = new PGlite();
  const query = async (text: string, params?: unknown[]) => (await pg.query<Record<string, unknown>>(text, params)).rows;
  try {
    await query(membershipSchema);
    await query("INSERT INTO mind_tree_members (email, role) VALUES ($1, 'editor'), ($2, 'viewer')", ["owner@example.com", "viewer@example.com"]);
    assert.equal(await memberRole(undefined, query), null);
    assert.equal(await memberRole({ email: "owner@example.com", emailVerified: false }, query), null);
    assert.equal(await memberRole({ email: "stranger@example.com", emailVerified: true }, query), null);
    assert.equal(await memberRole({ email: "Owner@Example.com", emailVerified: true }, query), "editor");
    assert.equal(await memberRole({ email: "viewer@example.com", emailVerified: true }, query), "viewer");
    await query("DELETE FROM mind_tree_members WHERE email = $1", ["owner@example.com"]);
    assert.equal(await memberRole({ email: "owner@example.com", emailVerified: true }, query), null);
  } finally { await pg.close(); }
});
