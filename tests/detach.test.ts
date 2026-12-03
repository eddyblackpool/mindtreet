import { test } from "node:test";
import assert from "node:assert/strict";
import {
  attachedBranches,
  countTasks,
  setBranchDetached,
  validMap,
  type MindMap,
} from "../lib/model";
import { useMap } from "../lib/store";
const seed = (): MindMap => ({
  title: "Test map",
  rootPosition: { x: 540, y: 295 },
  notes: [],
  branches: [
    {
      id: "work",
      title: "Work",
      color: "#9b68ee",
      icon: "laptop",
      side: "left",
      position: { x: 0, y: 20 },
      collapsed: false,
      archived: false,
      tasks: [
        { id: "w1", title: "Finish project", done: true },
        { id: "w2", title: "Review", done: false },
      ],
    },
    {
      id: "projects",
      title: "Projects",
      color: "#9864ed",
      icon: "rocket",
      side: "right",
      position: { x: 880, y: 520 },
      collapsed: true,
      archived: false,
      tasks: [
        {
          id: "p1",
          title: "Side project",
          done: false,
          children: [
            { id: "p11", title: "Prototype", done: true },
            { id: "p12", title: "Publish", done: false },
          ],
        },
      ],
    },
  ],
});

test("existing JSON maps remain valid and attached without a detached field", () => {
  const map = seed();
  map.branches.forEach((b) => delete b.detached);
  assert.ok(validMap(map));
  assert.equal(
    attachedBranches(map).length,
    map.branches.filter((b) => !b.archived).length,
  );
});

test("detaching and restoring a project preserves nested tasks, layout, and map data", () => {
  const map = seed();
  const project = map.branches.find((b) =>
    b.tasks.some((t) => t.children?.length),
  )!;
  assert.ok(project, "fixture needs a branch with nested tasks");
  const original = structuredClone(project);
  setBranchDetached(map, project.id, true);
  assert.ok(!attachedBranches(map).some((b) => b.id === project.id));
  assert.equal(project.archived, original.archived);
  const reloaded: MindMap = JSON.parse(JSON.stringify(map));
  assert.ok(validMap(reloaded));
  assert.equal(
    reloaded.branches.find((b) => b.id === project.id)!.detached,
    true,
  );
  setBranchDetached(reloaded, project.id, false);
  const restored = reloaded.branches.find((b) => b.id === project.id)!;
  assert.deepEqual(restored.tasks, original.tasks);
  assert.deepEqual(restored.position, original.position);
  assert.deepEqual(
    { ...restored, detached: undefined },
    { ...original, detached: undefined },
  );
  assert.ok(attachedBranches(reloaded).some((b) => b.id === project.id));
});

test("detached tasks stop contributing to active progress and return on restore", () => {
  const map = seed();
  const id = map.branches.find((b) => !b.archived)!.id;
  const before = countTasks(attachedBranches(map).flatMap((b) => b.tasks));
  const removed = countTasks(map.branches.find((b) => b.id === id)!.tasks);
  setBranchDetached(map, id, true);
  assert.deepEqual(countTasks(attachedBranches(map).flatMap((b) => b.tasks)), {
    done: before.done - removed.done,
    total: before.total - removed.total,
  });
  setBranchDetached(map, id, false);
  assert.deepEqual(
    countTasks(attachedBranches(map).flatMap((b) => b.tasks)),
    before,
  );
});

test("detaching every branch leaves a valid empty active map that can be restored", () => {
  const map = seed();
  const active = attachedBranches(map).map((b) => b.id);
  active.forEach((id) => setBranchDetached(map, id, true));
  assert.deepEqual(countTasks(attachedBranches(map).flatMap((b) => b.tasks)), {
    done: 0,
    total: 0,
  });
  assert.ok(validMap(map));
  active.forEach((id) => setBranchDetached(map, id, false));
  assert.equal(attachedBranches(map).length, active.length);
});

test("undo and redo work for both detachment and restoration without losing tasks", () => {
  const original = seed();
  const id = original.branches[0].id;
  const store = useMap;
  store.getState().setInitial(original);
  store.getState().change((m) => setBranchDetached(m, id, true));
  assert.equal(store.getState().map!.branches[0].detached, true);
  store.getState().undo();
  assert.deepEqual(store.getState().map, original);
  store.getState().redo();
  assert.equal(store.getState().map!.branches[0].detached, true);
  store.getState().change((m) => setBranchDetached(m, id, false));
  store.getState().undo();
  assert.equal(store.getState().map!.branches[0].detached, true);
  store.getState().redo();
  assert.equal(store.getState().map!.branches[0].detached, false);
  assert.deepEqual(
    store.getState().map!.branches[0].tasks,
    original.branches[0].tasks,
  );
  assert.deepEqual(
    original,
    seed(),
    "history must not mutate the original map",
  );
});

test("archive state cannot be bypassed by restoring a detached branch", () => {
  const map = seed();
  const branch = map.branches[0];
  branch.detached = true;
  branch.archived = true;
  const before = structuredClone(map);
  setBranchDetached(map, branch.id, false);
  setBranchDetached(map, "missing-id", true);
  assert.deepEqual(map, before);
  assert.ok(!attachedBranches(map).some((b) => b.id === branch.id));
});

test("JSON validation rejects malformed detached state", () => {
  const map = seed();
  (map.branches[0] as unknown as { detached: unknown }).detached = "yes";
  assert.equal(validMap(map), false);
});
