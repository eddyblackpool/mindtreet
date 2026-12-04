import { createSession } from "./auth-fixture";
import test from "node:test";
import assert from "node:assert/strict";
import { writeFile, mkdir, unlink } from "node:fs/promises";
import { createProjectShare, sharedProject, PROJECT_VIEW_COOKIE, SESSION_COOKIE } from "../lib/access";
import { GET as shareLink } from "../app/api/share-link/route";
import { GET as openLink } from "../app/share/route";
import { GET as sharedRead } from "../app/api/shared-map/route";
import { GET as projects, POST as createProject } from "../app/api/projects/route";
import { GET as readMap, PUT as writeMap } from "../app/api/map/route";
import { GET as progress } from "../app/api/progress/route";
import { GET as attachment, POST as upload } from "../app/api/attachments/route";
import type { MindMap } from "../lib/model";

test("generated share grants only one project and rejects edits, project browsing, and unrelated attachments", async () => {
  const id = crypto.randomUUID(), other = crypto.randomUUID();
  const fileId = crypto.randomUUID();
  const map: MindMap = { title: "Shared project", rootPosition: { x: 0, y: 0 }, notes: [{ id: "note", text: "Private note", position: { x: 0, y: 0 } }], branches: [{
    id: "branch", title: "Visible branch", color: "#123456", icon: "leaf", side: "right", position: { x: 400, y: 0 }, collapsed: true, archived: false,
    tasks: [{ id: "task", title: "Visible task", done: false, description: "Shared details", attachments: [{ id: fileId, name: "brief.pdf", type: "application/pdf", size: 12 }] }],
  }] };
  await mkdir(new URL("../data/projects/", import.meta.url), { recursive: true });
  await writeFile(new URL(`../data/projects/${id}.json`, import.meta.url), JSON.stringify(map));
  const request = (path: string, token?: string, method = "GET") => new Request(`http://localhost${path}`, {
    method, headers: token ? { cookie: `${PROJECT_VIEW_COOKIE}=${token}` } : {},
  });
  try {
    const editor = `${SESSION_COOKIE}=${createSession("editor")}`;
    const generated = await shareLink(new Request(`http://localhost/api/share-link?project=${id}`, { headers: { cookie: editor } }));
    assert.equal(generated.status, 200);
    const path = (await generated.json()).path;
    const token = new URL(path, "http://localhost").searchParams.get("token")!;
    assert.equal(sharedProject(token), id);
    assert.equal(sharedProject(`${token}tampered`), null);
    assert.equal(sharedProject(token, Date.now() + 31 * 86400_000), null);
    assert.equal(sharedProject(createProjectShare(other)), other);
    const redirect = await openLink(request(path));
    assert.equal(redirect.status, 303);
    assert.equal(redirect.headers.get("location"), `/view?project=${id}`);
    for (const view of ["map", "list", "progress"]) {
      const alternate = await openLink(request(`${path}&view=${view}`));
      assert.equal(alternate.headers.get("location"), `/view?project=${id}`);
    }
    assert.ok(redirect.headers.get("set-cookie")?.includes(PROJECT_VIEW_COOKIE));
    const data = await sharedRead(request(`/api/shared-map?project=${id}`, token));
    assert.equal(data.status, 200);
    const body = await data.json();
    assert.equal(body.title, "Shared project");
    assert.equal(body.branches[0].tasks[0].description, "Shared details");
    assert.equal(body.notes.length, 0);
    assert.equal(body.branches[0].collapsed, false);
    assert.equal((await sharedRead(request(`/api/shared-map?project=${other}`, token))).status, 403);
    assert.equal((await sharedRead(request("/api/shared-map", token))).status, 403);
    assert.equal((await progress(request(`/api/progress?project=${other}`, token))).status, 403);
    assert.equal((await projects(request("/api/projects", token))).status, 403);
    assert.equal((await createProject(request("/api/projects", token, "POST"))).status, 403);
    assert.equal((await readMap(request(`/api/map?project=${id}`, token))).status, 401);
    assert.equal((await writeMap(request(`/api/map?project=${id}`, token, "PUT"))).status, 403);
    assert.equal((await shareLink(request(`/api/share-link?project=${id}`, token))).status, 403);
    assert.equal((await upload(request("/api/attachments", token, "POST"))).status, 403);
    assert.equal((await attachment(request(`/api/attachments?id=${crypto.randomUUID()}`, token))).status, 403);
    assert.equal((await openLink(request(`/share?token=${token}x`))).status, 403);
    assert.equal((await sharedRead(request(`/api/shared-map?project=${id}`))).status, 403);
  } finally { await unlink(new URL(`../data/projects/${id}.json`, import.meta.url)); }
});
