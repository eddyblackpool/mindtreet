import { createSession } from "./auth-fixture";
import test from "node:test";
import assert from "node:assert/strict";
import { readFile, unlink } from "node:fs/promises";
import { POST, GET } from "../app/api/attachments/route";
import { SESSION_COOKIE } from "../lib/access";
import { validMap, type MindMap } from "../lib/model";
import { progressSnapshot } from "../lib/progress";

const seed = async () => JSON.parse(await readFile(new URL("../data/mind-tree.json", import.meta.url), "utf8")) as MindMap;
test("node descriptions and attachments survive JSON and remain private in shared progress", async () => {
  const map = await seed();
  const content = { description: "Notes\nMore detail", attachments: [{ id: crypto.randomUUID(), name: "brief.pdf", type: "application/pdf", size: 200 }] };
  Object.assign(map, content);
  Object.assign(map.branches[0], content);
  Object.assign(map.branches[0].tasks[0], content);
  const restored = JSON.parse(JSON.stringify(map));
  assert.ok(validMap(restored));
  assert.deepEqual(restored.branches[0].attachments, content.attachments);
  const publicData = JSON.stringify(progressSnapshot(map, null));
  assert.equal(publicData.includes("brief.pdf"), false);
  assert.equal(publicData.includes("More detail"), false);
  restored.attachments![0].id = "../../secret";
  assert.equal(validMap(restored), false);
  restored.attachments = [];
  restored.description = "a".repeat(50_001);
  assert.equal(validMap(restored), false);
});

test("attachments require editor access, round-trip files, and force document downloads", async () => {
  const cookie = `${SESSION_COOKIE}=${createSession("editor")}`;
  const upload = (file: File, auth = true, origin = "http://localhost") => {
    const body = new FormData(); body.append("file", file);
    return POST(new Request("http://localhost/api/attachments", {
      method: "POST", headers: { ...(auth ? { cookie } : {}), origin }, body,
    }));
  };
  const document = new File(["<script>alert(1)</script>"], "brief.html", { type: "text/html" });
  assert.equal((await upload(document, false)).status, 403);
  assert.equal((await upload(document, true, "http://foreign.example")).status, 403);
  assert.equal((await upload(new File([new Uint8Array(3_000_001)], "large.pdf"))).status, 413);
  const ids: string[] = [];
  try {
    for (const file of [document, new File(["image bytes"], "picture.png", { type: "image/png" })]) {
      const response = await upload(file);
      assert.equal(response.status, 200);
      const attachment = await response.json(); ids.push(attachment.id);
      assert.equal(attachment.name, file.name);
      const url = `http://localhost/api/attachments?id=${attachment.id}`;
      assert.equal((await GET(new Request(url))).status, 403);
      const downloaded = await GET(new Request(url, { headers: { cookie } }));
      assert.equal(await downloaded.text(), await file.text());
      assert.equal(downloaded.headers.get("x-content-type-options"), "nosniff");
      assert.equal(downloaded.headers.get("content-type"), file.type === "image/png" ? "image/png" : "application/octet-stream");
      const forced = await GET(new Request(`${url}&download=1`, { headers: { cookie } }));
      assert.ok(forced.headers.get("content-disposition")?.startsWith("attachment;"));
    }
    assert.equal((await GET(new Request("http://localhost/api/attachments?id=../../secret", { headers: { cookie } }))).status, 404);
  } finally {
    await Promise.all(ids.map((id) => unlink(new URL(`../data/attachments/${id}`, import.meta.url))));
  }
});
