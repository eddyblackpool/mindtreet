import test from "node:test";
import assert from "node:assert/strict";
import {
  createSession,
  sessionRole,
  roleForKey,
  requestRole,
  SESSION_COOKIE,
} from "../lib/access";
import { progressSnapshot } from "../lib/progress";
import type { MindMap } from "../lib/model";
const fixture = (): MindMap => ({
  title: "Avora 8",
  rootPosition: { x: 1, y: 2 },
  notes: [
    { id: "secret", text: "Private internal notes", position: { x: 3, y: 4 } },
  ],
  branches: [
    {
      id: "active",
      title: "Core",
      color: "#9b68ee",
      icon: "laptop",
      side: "left",
      position: { x: 10, y: 20 },
      collapsed: false,
      archived: false,
      tasks: [
        { id: "t1", title: "Sign in", done: true, position: { x: 5, y: 6 } },
        { id: "t2", title: "Voice", done: false },
      ],
    },
    {
      id: "future",
      title: "Home",
      color: "#40b5aa",
      icon: "leaf",
      side: "right",
      position: { x: 20, y: 30 },
      collapsed: false,
      archived: false,
      detached: true,
      tasks: [{ id: "t3", title: "Device", done: false }],
    },
    {
      id: "sample",
      title: "Old demo",
      color: "#9864ed",
      icon: "leaf",
      side: "left",
      position: { x: 0, y: 0 },
      collapsed: false,
      archived: true,
      tasks: [],
    },
  ],
});
test("CEO projection reports progress honestly without internal notes, positions, or archived data", () => {
  const snapshot = progressSnapshot(fixture(), "2026-12-04T01:00:00.000Z");
  assert.equal(snapshot.percent, 50);
  assert.equal(snapshot.done, 1);
  assert.equal(snapshot.total, 2);
  assert.equal(snapshot.branches.length, 2);
  assert.equal(snapshot.branches[1].detached, true);
  const json = JSON.stringify(snapshot);
  assert.ok(!json.includes("Private internal notes"));
  assert.ok(!json.includes("position"));
  assert.ok(!json.includes("Old demo"));
});
test("viewer access cannot be upgraded to editor, and expired/tampered sessions fail closed", () => {
  const old = {
    vercel: process.env.VERCEL,
    editor: process.env.EDITOR_ACCESS_KEY,
    viewer: process.env.VIEWER_ACCESS_KEY,
  };
  try {
    process.env.VERCEL = "1";
    process.env.EDITOR_ACCESS_KEY = "e".repeat(48);
    process.env.VIEWER_ACCESS_KEY = "v".repeat(48);
    const now = Date.now();
    const viewer = createSession("viewer", now);
    assert.equal(sessionRole(viewer, now), "viewer");
    assert.equal(roleForKey("v".repeat(48)), "viewer");
    assert.equal(roleForKey("wrong"), null);
    assert.equal(sessionRole(viewer.replace("viewer", "editor"), now), null);
    assert.equal(sessionRole(viewer, now + 8 * 86400000), null);
    assert.equal(sessionRole(undefined), null);
    assert.equal(
      requestRole(
        new Request("https://example.com", {
          headers: { Cookie: `${SESSION_COOKIE}=${viewer}` },
        }),
      ),
      "viewer",
    );
  } finally {
    for (const [key, value] of Object.entries({
      VERCEL: old.vercel,
      EDITOR_ACCESS_KEY: old.editor,
      VIEWER_ACCESS_KEY: old.viewer,
    })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
test("deployed routes reject unauthenticated readers and viewer writes before touching storage", async () => {
  const old = {
    vercel: process.env.VERCEL,
    editor: process.env.EDITOR_ACCESS_KEY,
    viewer: process.env.VIEWER_ACCESS_KEY,
  };
  try {
    process.env.VERCEL = "1";
    process.env.EDITOR_ACCESS_KEY = "e".repeat(48);
    process.env.VIEWER_ACCESS_KEY = "v".repeat(48);
    const { GET, PUT } = await import("../app/api/map/route");
    const { GET: readProgress } = await import("../app/api/progress/route");
    const { GET: shareLink } = await import("../app/api/share-link/route");
    assert.equal(
      (await GET(new Request("https://example.com/api/map"))).status,
      401,
    );
    assert.equal(
      (await readProgress(new Request("https://example.com/api/progress")))
        .status,
      401,
    );
    const cookie = `${SESSION_COOKIE}=${createSession("viewer")}`;
    assert.equal(
      (
        await PUT(
          new Request("https://example.com/api/map", {
            method: "PUT",
            headers: { Cookie: cookie },
            body: JSON.stringify(fixture()),
          }),
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await shareLink(
          new Request("https://example.com/api/share-link", {
            headers: { Cookie: cookie },
          }),
        )
      ).status,
      403,
    );
  } finally {
    for (const [key, value] of Object.entries({
      VERCEL: old.vercel,
      EDITOR_ACCESS_KEY: old.editor,
      VIEWER_ACCESS_KEY: old.viewer,
    })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("production never enables the development default login or a predictable editor session", () => {
  const names = [
    "VERCEL",
    "EDITOR_ACCESS_KEY",
    "ADMIN_PASSWORD",
    "SESSION_SECRET",
  ];
  const old = names.map((n) => process.env[n]);
  try {
    names.forEach((n) => delete process.env[n]);
    process.env.VERCEL = "1";
    assert.equal(sessionRole(undefined), null);
    assert.throws(() => createSession("editor"), /not configured/);
  } finally {
    names.forEach((name, i) => {
      if (old[i] === undefined) delete process.env[name];
      else process.env[name] = old[i];
    });
  }
});

test("weak private-read ETags are normalized for conditional Blob writes", async () => {
  const { blobRevision } = await import("../lib/map-storage");
  assert.equal(blobRevision('W/"revision-1"'), '"revision-1"');
  assert.equal(blobRevision('"revision-1"'), '"revision-1"');
});
