import { createSession } from "./auth-fixture";
import test from "node:test";
import assert from "node:assert/strict";
import { readFile, unlink } from "node:fs/promises";
import { GET as list, POST as create } from "../app/api/projects/route";
import { GET as read, PUT as write } from "../app/api/map/route";
import { GET as progress } from "../app/api/progress/route";
import { SESSION_COOKIE } from "../lib/access";
import { loadMap, saveMap } from "../lib/map-persistence";

test("projects create, list, reload and save independently without changing the existing map", async () => {
  const original = await readFile(new URL("../data/mind-tree.json", import.meta.url), "utf8");
  const cookie = `${SESSION_COOKIE}=${createSession("editor")}`;
  const ids: string[] = [];
  const headers = { cookie, "Content-Type": "application/json", origin: "http://localhost" };
  const createRequest = (title: string, auth = true) => new Request("http://localhost/api/projects", {
    method: "POST", headers: auth ? headers : {}, body: JSON.stringify({ title }),
  });
  const fetcher: typeof fetch = async (input, options) => {
    const request = new Request(new URL(String(input), "http://localhost"), { ...options, headers: { ...Object.fromEntries(new Headers(options?.headers)), cookie } });
    return request.method === "PUT" ? write(request) : read(request);
  };
  try {
    assert.equal((await list(new Request("http://localhost/api/projects"))).status, 403);
    assert.equal((await create(createRequest("Private", false))).status, 403);
    assert.equal((await create(createRequest(" "))).status, 400);
    for (const title of ["First project", "Second project"]) {
      const result = await create(createRequest(title));
      assert.equal(result.status, 201);
      ids.push((await result.json()).id);
    }
    const projects = await (await list(new Request("http://localhost/api/projects", { headers }))).json();
    assert.ok(projects.some((p: { id: string }) => p.id === "default"));
    for (const id of ids) assert.ok(projects.some((p: { id: string }) => p.id === id));
    const first = await loadMap({ projectId: ids[0], fetcher });
    assert.equal(first.map.title, "First project");
    first.map.title = "Renamed first project";
    await saveMap(first.map, first.mode, { projectId: ids[0], revision: first.revision, fetcher });
    assert.equal((await loadMap({ projectId: ids[0], fetcher })).map.title, "Renamed first project");
    assert.equal((await loadMap({ projectId: ids[1], fetcher })).map.title, "Second project");
    await assert.rejects(saveMap(first.map, first.mode, { projectId: ids[0], revision: first.revision, fetcher }), /newer version/);
    const snapshot = await (await progress(new Request(`http://localhost/api/progress?project=${ids[1]}`, { headers }))).json();
    assert.equal(snapshot.title, "Second project");
    assert.equal(await readFile(new URL("../data/mind-tree.json", import.meta.url), "utf8"), original);
    assert.equal((await read(new Request("http://localhost/api/map?project=../../secret", { headers }))).status, 400);
  } finally {
    await Promise.all(ids.map((id) => unlink(new URL(`../data/projects/${id}.json`, import.meta.url))));
  }
});
