import test from "node:test";
import assert from "node:assert/strict";
import { loadMap, saveMap, createMapSaver, MAP_STORAGE_KEY } from "../lib/map-persistence";
import type { MindMap } from "../lib/model";
const fixture = (): MindMap => ({
  title: "Avora 8",
  workspaceName: "Avora 8",
  rootPosition: { x: 0, y: 0 },
  notes: [],
  branches: [],
});
function storage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}
function fetcher(map: MindMap, mode: "file" | "browser"): typeof fetch {
  return async () =>
    Response.json(map, { headers: { "X-Mind-Tree-Storage": mode } });
}
test("hosted edits survive a reload and take precedence over a newer deployment seed", async () => {
  const memory = storage(),
    seed = fixture();
  const initial = await loadMap({
    storage: memory,
    fetcher: fetcher(seed, "browser"),
  });
  assert.equal(initial.mode, "browser");
  const edited = structuredClone(initial.map);
  edited.title = "Edited map";
  edited.notes.push({
    id: "note",
    text: "Persist me",
    position: { x: 30, y: 40 },
  });
  await saveMap(edited, "browser", {
    storage: memory,
    fetcher: async () => {
      throw Error("Browser saves must not hit the server");
    },
  });
  const reloaded = await loadMap({
    storage: memory,
    fetcher: fetcher({ ...seed, title: "New deployment seed" }, "browser"),
  });
  assert.deepEqual(reloaded.map, edited);
});
test("local development keeps using the file API and ignores browser data", async () => {
  const memory = storage();
  memory.setItem(
    MAP_STORAGE_KEY,
    JSON.stringify({ ...fixture(), title: "Browser copy" }),
  );
  const loaded = await loadMap({
    storage: memory,
    fetcher: fetcher(fixture(), "file"),
  });
  assert.equal(loaded.mode, "file");
  assert.equal(loaded.map.title, "Avora 8");
  let written: unknown;
  await saveMap(loaded.map, "file", {
    storage: memory,
    fetcher: async (_url, init) => {
      assert.equal(init?.method, "PUT");
      written = JSON.parse(init!.body as string);
      return Response.json({ saved: true });
    },
  });
  assert.deepEqual(written, loaded.map);
});
test("corrupt browser data is kept intact rather than silently replaced with the seed", async () => {
  const memory = storage();
  memory.setItem(MAP_STORAGE_KEY, "broken-json");
  await assert.rejects(
    () => loadMap({ storage: memory, fetcher: fetcher(fixture(), "browser") }),
    /unreadable/,
  );
  assert.equal(memory.getItem(MAP_STORAGE_KEY), "broken-json");
});
test("storage and network failures are reported instead of claiming a successful save", async () => {
  const blocked = {
    getItem: () => null,
    setItem: () => {
      throw Error("Storage quota exceeded");
    },
  };
  await assert.rejects(
    () => saveMap(fixture(), "browser", { storage: blocked }),
    /quota/,
  );
  await assert.rejects(
    () =>
      saveMap(fixture(), "file", {
        fetcher: async () =>
          Response.json({ error: "failed" }, { status: 500 }),
      }),
    /Could not save/,
  );
});

test("shared mode uses the server copy, sends its revision, and rejects stale overwrites", async () => {
  const memory = storage();
  memory.setItem(
    MAP_STORAGE_KEY,
    JSON.stringify({ ...fixture(), title: "Outdated browser copy" }),
  );
  const loaded = await loadMap({
    storage: memory,
    fetcher: async () =>
      Response.json(fixture(), {
        headers: { "X-Mind-Tree-Storage": "shared", ETag: 'W/"proxy-etag"', "X-Mind-Tree-Revision": "revision-1" },
      }),
  });
  assert.equal(loaded.mode, "shared");
  assert.equal(loaded.map.title, "Avora 8");
  assert.equal(loaded.revision, "revision-1");
  const saved = await saveMap(loaded.map, "shared", {
    revision: loaded.revision,
    fetcher: async (_url, options) => {
      assert.equal(new Headers(options?.headers).get("X-Mind-Tree-Revision"), "revision-1");
      return Response.json(
        { saved: true },
        { headers: { ETag: 'W/"another-proxy-etag"', "X-Mind-Tree-Revision": "revision-2" } },
      );
    },
  });
  assert.equal(saved.revision, "revision-2");
  await assert.rejects(
    () =>
      saveMap(loaded.map, "shared", {
        revision: "outdated",
        fetcher: async () =>
          Response.json({ error: "conflict" }, { status: 409 }),
      }),
    /newer version/,
  );
});

test("autosave and pagehide serialize section task edits without conflicting or saving twice", async () => {
  const initial = fixture();
  initial.branches.push({ id: "section", title: "Section", color: "#ff0000", icon: "leaf", side: "right", position: { x: 0, y: 0 }, tasks: [], collapsed: false, archived: false });
  const first = structuredClone(initial);
  first.branches[0].tasks.push({ id: "task-1", title: "First task", done: false });
  const second = structuredClone(first);
  second.branches[0].tasks.push({ id: "task-2", title: "Second task", done: false });
  let revision = 0;
  let persisted = initial;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const saver = createMapSaver(initial, "0", "shared", {
    fetcher: async (_url, options) => {
      const expected = new Headers(options?.headers).get("X-Mind-Tree-Revision");
      if (revision === 0) await gate;
      if (expected !== String(revision)) return Response.json({}, { status: 409 });
      persisted = JSON.parse(options?.body as string);
      return Response.json({ saved: true }, { headers: { "X-Mind-Tree-Revision": String(++revision) } });
    },
  });
  const pending = saver(first);
  const flush = saver(first, true);
  const next = saver(second, true);
  release();
  await Promise.all([pending, flush, next]);
  assert.equal(revision, 2);
  assert.deepEqual(persisted, second);
});
