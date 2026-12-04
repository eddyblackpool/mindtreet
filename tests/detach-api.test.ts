import { createSession } from "./auth-fixture";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { setBranchDetached, type MindMap } from "../lib/model";
import { SESSION_COOKIE } from "../lib/access";

test("local API saves detached state, reloads it, and restores nested tasks on disk", async () => {
  const originalCwd = process.cwd();
  const originalVercel = process.env.VERCEL;
  delete process.env.VERCEL;
  const directory = await mkdtemp(
    path.join(tmpdir(), "mind-tree-detach-test-"),
  );
  const fixture: MindMap = {
    title: "Persistence test",
    rootPosition: { x: 0, y: 0 },
    notes: [],
    branches: [
      {
        id: "project",
        title: "Project",
        color: "#9864ed",
        icon: "rocket",
        side: "right",
        position: { x: 600, y: 250 },
        collapsed: true,
        archived: false,
        tasks: [
          {
            id: "p1",
            title: "Launch",
            done: false,
            children: [
              { id: "p11", title: "Prototype", done: true },
              { id: "p12", title: "Publish", done: false },
            ],
          },
        ],
      },
    ],
  };
  fixture.branches[0].tasks[0].position = { x: 310, y: -75 };
  try {
    await mkdir(path.join(directory, "data"));
    const file = path.join(directory, "data", "mind-tree.json");
    await writeFile(file, JSON.stringify(fixture));
    process.chdir(directory);
    // Import after switching to an isolated directory: never touch the user's map.
    const { GET, PUT } = await import("../app/api/map/route");
    let cookie = `${SESSION_COOKIE}=${createSession("editor")}`;
    const read = () => GET(new Request("http://localhost/api/map", {
      headers: { Cookie: cookie },
    }));
    const save = (map: unknown) =>
      PUT(
        new Request("http://localhost/api/map", {
          method: "PUT",
          body: JSON.stringify(map),
          headers: { "Content-Type": "application/json", Cookie: cookie },
        }),
      );
    const map: MindMap = await (await read()).json();
    setBranchDetached(map, "project", true);
    assert.equal((await save(map)).status, 200);
    const reloaded: MindMap = await (await read()).json();
    assert.equal(reloaded.branches[0].detached, true);
    assert.deepEqual(JSON.parse(await readFile(file, "utf8")), reloaded);
    assert.deepEqual(reloaded.branches[0].tasks, fixture.branches[0].tasks);
    const invalid = structuredClone(reloaded) as unknown as {
      branches: { detached: unknown }[];
    };
    invalid.branches[0].detached = "invalid";
    assert.equal((await save(invalid)).status, 400);
    assert.deepEqual(await (await read()).json(), reloaded);
    setBranchDetached(reloaded, "project", false);
    assert.equal((await save(reloaded)).status, 200);
    const restored = await (await read()).json();
    assert.equal(restored.branches[0].detached, false);
    assert.deepEqual(
      restored.branches[0].position,
      fixture.branches[0].position,
    );
    assert.deepEqual(restored.branches[0].tasks, fixture.branches[0].tasks);
    process.env.VERCEL = "1";
    cookie = "";
    const hosted = await GET();
    assert.equal(hosted.status, 401);
    const before = await readFile(file, "utf8");
    assert.equal(
      (await save({ ...restored, title: "Do not write to Vercel filesystem" }))
        .status,
      403,
    );
    assert.equal(await readFile(file, "utf8"), before);
  } finally {
    if (originalVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = originalVercel;
    process.chdir(originalCwd);
    await rm(directory, { recursive: true, force: true });
  }
});
