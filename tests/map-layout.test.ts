import test from "node:test";
import assert from "node:assert/strict";
import { createMapLayout, taskNodeId } from "../lib/map-layout";
import type { MindMap } from "../lib/model";
const fixture = (): MindMap => ({
  title: "Map",
  rootPosition: { x: 540, y: 300 },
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
        { id: "one", title: "One", done: false },
        { id: "two", title: "Two", done: true },
      ],
    },
  ],
});
test("branch hit area is the visible category, not the surrounding task cluster", () => {
  const branch = createMapLayout(fixture()).nodes.find((n) => n.id === "work")!;
  assert.equal(branch.width, 207);
  assert.equal(branch.height, 80);
});
test("each visible task is an independent node parented to its category", () => {
  const map = fixture();
  const { nodes } = createMapLayout(map);
  const branch = nodes.find((n) => n.id === "work")!;
  assert.equal(branch.parentId, "root");
  for (const task of map.branches[0].tasks) {
    const node = nodes.find((n) => n.id === taskNodeId("work", task.id));
    assert.ok(node);
    assert.equal(node.parentId, "work");
    assert.equal(node.width, 181);
    assert.equal(node.height, 35);
  }
});

import { persistNodePositions } from "../lib/map-layout";
import { validMap, setBranchDetached } from "../lib/model";
import { useMap } from "../lib/store";
function world(map: MindMap, id: string): { x: number; y: number } {
  const { nodes } = createMapLayout(map);
  function point(nodeId: string): { x: number; y: number } {
    const node = nodes.find((n) => n.id === nodeId)!;
    assert.ok(node);
    if (!node.parentId) return node.position;
    const parent = point(node.parentId);
    return { x: parent.x + node.position.x, y: parent.y + node.position.y };
  }
  return point(id);
}
test("existing JSON positions retain their visible card positions", () => {
  const map = fixture();
  assert.deepEqual(world(map, taskNodeId("work", "one")), { x: 0, y: 20 });
  assert.deepEqual(world(map, taskNodeId("work", "two")), { x: 0, y: 63 });
});
test("moving a task changes only that child and survives JSON reload", () => {
  const map = fixture();
  const before = structuredClone(map);
  const sibling = world(map, taskNodeId("work", "two"));
  const parent = world(map, "work");
  persistNodePositions(map, [
    { id: taskNodeId("work", "one"), position: { x: -300, y: 75 } },
  ]);
  assert.deepEqual(world(map, "work"), parent);
  assert.deepEqual(world(map, taskNodeId("work", "two")), sibling);
  assert.deepEqual(map.branches[0].position, before.branches[0].position);
  const restored = JSON.parse(JSON.stringify(map));
  assert.ok(validMap(restored));
  assert.deepEqual(world(restored, taskNodeId("work", "one")), {
    x: parent.x - 300,
    y: parent.y + 75,
  });
});
test("moving a category carries all children, including individually repositioned tasks", () => {
  const map = fixture();
  persistNodePositions(map, [
    { id: taskNodeId("work", "one"), position: { x: -300, y: 75 } },
  ]);
  const before = map.branches[0].tasks.map((t) =>
    world(map, taskNodeId("work", t.id)),
  );
  const parent = createMapLayout(map).nodes.find((n) => n.id === "work")!;
  persistNodePositions(map, [
    {
      id: "work",
      position: { x: parent.position.x + 90, y: parent.position.y - 45 },
    },
  ]);
  assert.deepEqual(
    map.branches[0].tasks.map((t) => world(map, taskNodeId("work", t.id))),
    before.map((p) => ({ x: p.x + 90, y: p.y - 45 })),
  );
  assert.deepEqual(map.rootPosition, { x: 540, y: 300 });
});
test("moving the root carries the complete attached tree but leaves parked branches and notes alone", () => {
  const map = fixture();
  map.notes.push({
    id: "note",
    text: "Independent note",
    position: { x: 100, y: 100 },
  });
  map.branches.push({
    ...structuredClone(map.branches[0]),
    id: "parked",
    detached: true,
  });
  const parked = structuredClone(map.branches[1]);
  const before = map.branches[0].tasks.map((t) =>
    world(map, taskNodeId("work", t.id)),
  );
  persistNodePositions(map, [{ id: "root", position: { x: 600, y: 400 } }]);
  assert.deepEqual(
    map.branches[0].tasks.map((t) => world(map, taskNodeId("work", t.id))),
    before.map((p) => ({ x: p.x + 60, y: p.y + 100 })),
  );
  assert.deepEqual(map.branches[1], parked);
  assert.deepEqual(map.notes[0].position, { x: 100, y: 100 });
});
test("collapse and detachment hide children without losing their saved positions", () => {
  const map = fixture();
  persistNodePositions(map, [
    { id: taskNodeId("work", "one"), position: { x: -400, y: 150 } },
  ]);
  const before = world(map, taskNodeId("work", "one"));
  map.branches[0].collapsed = true;
  assert.equal(
    createMapLayout(map).nodes.some((n) => n.type === "task"),
    false,
  );
  map.branches[0].collapsed = false;
  setBranchDetached(map, "work", true);
  assert.equal(
    createMapLayout(map).nodes.some((n) => n.id === "work"),
    false,
  );
  setBranchDetached(map, "work", false);
  assert.deepEqual(world(map, taskNodeId("work", "one")), before);
});
test("task drags participate in undo and redo and invalid positions cannot be saved", () => {
  const map = fixture();
  useMap.getState().setInitial(map);
  useMap
    .getState()
    .change((m) =>
      persistNodePositions(m, [
        { id: taskNodeId("work", "one"), position: { x: -320, y: 60 } },
      ]),
    );
  useMap.getState().undo();
  assert.deepEqual(useMap.getState().map, map);
  useMap.getState().redo();
  assert.deepEqual(useMap.getState().map!.branches[0].tasks[0].position, {
    x: -320,
    y: 60,
  });
  const invalid = structuredClone(map);
  invalid.branches[0].tasks[0].position = { x: Infinity, y: 0 };
  assert.equal(validMap(invalid), false);
});
