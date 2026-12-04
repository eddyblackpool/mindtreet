import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { postgresStorage } from "../lib/postgres-storage";
import type { MindMap } from "../lib/model";

test("Postgres preserves full maps, isolates projects, and rejects stale or competing saves", async () => {
  const pg = new PGlite();
  const db = postgresStorage(async (sql, params) => (await pg.query<Record<string, unknown>>(sql, params)).rows);
  try {
    await db.setup();
    await db.setup();
    const map: MindMap = { title: "Saved project", rootPosition: { x: 10, y: 20 }, rootCollapsed: true, notes: [{ id: "note", text: "Keep me", position: { x: 1, y: 2 } }], branches: [{ id: "branch", title: "Branch", color: "#ff0000", icon: "leaf", side: "left", position: { x: 0, y: 0 }, collapsed: true, archived: false, tasks: [{ id: "parent", title: "Parent", done: false, collapsed: true, children: [{ id: "child", title: "Child", done: true }] }] }] };
    const first = await db.write("default", map, "seed");
    assert.ok(first);
    assert.deepEqual((await db.read("default")).map, map);
    assert.equal(await db.write("default", { ...map, title: "Overwrite" }, "seed"), null);
    assert.equal(await db.write("default", map), null);
    const edited = { ...map, title: "Updated" };
    const results = await Promise.all([db.write("default", edited, first.revision), db.write("default", map, first.revision)]);
    assert.equal(results.filter(Boolean).length, 1);
    assert.equal(await db.write("default", map, first.revision), null);
    const other = await db.write("other", { ...map, title: "Other" }, "seed");
    assert.ok(other);
    assert.equal((await db.read("other")).map.title, "Other");
    assert.equal((await db.list()).length, 2);
    await assert.rejects(db.read("missing"), /not found/);
    await assert.rejects(db.write("invalid", {} as MindMap, "seed"), /Invalid map/);
  } finally { await pg.close(); }
});
