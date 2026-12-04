import test from "node:test";
import assert from "node:assert/strict";
import { attachNode, canAttachNode, findAttachTarget, type TreeNodeRef } from "../lib/node-attachment";
import { createAlignedMapLayout, alignMapNodes, taskNodeId } from "../lib/map-layout";
import { validMap, findTask, type MindMap } from "../lib/model";
import { useMap } from "../lib/store";
const fixture = (): MindMap => ({
  title: "Map", rootPosition: { x: 0, y: 0 }, notes: [], branches: [
    { id: "a", title: "A", color: "#123456", icon: "leaf", side: "left", position: { x: -500, y: 0 }, collapsed: false, archived: false,
      tasks: [{ id: "one", title: "One", done: true, description: "Keep this", attachments: [{ id: "12345678-1234-1234-1234-123456789012", name: "brief.pdf", type: "application/pdf", size: 10 }],
        children: [{ id: "child", title: "Child", done: true }] }, { id: "two", title: "Two", done: false }] },
    { id: "b", title: "B", color: "#654321", icon: "leaf", side: "right", position: { x: 500, y: 0 }, collapsed: true, archived: false,
      tasks: [{ id: "three", title: "Three", done: false }] },
  ],
});
const task = (branch: string, task: string): TreeNodeRef => ({ kind: "task", branch, task });
const branch = (branch: string): TreeNodeRef => ({ kind: "branch", branch });
test("attaching across branches preserves the complete subtree and saves its new parent", () => {
  const map = fixture();
  const original = structuredClone(map.branches[0].tasks[0]);
  assert.equal(attachNode(map, task("a", "one"), task("b", "three")), true);
  alignMapNodes(map);
  assert.equal(findTask(map.branches[0].tasks, "one"), undefined);
  const moved = findTask(map.branches[1].tasks, "one")!;
  assert.equal(moved.description, original.description);
  assert.deepEqual(moved.attachments, original.attachments);
  assert.equal(moved.done, true);
  assert.equal(moved.children![0].id, "child");
  assert.equal(map.branches[1].collapsed, false);
  const restored = JSON.parse(JSON.stringify(map));
  assert.ok(validMap(restored));
  assert.equal(findTask(restored.branches[1].tasks, "three")!.children![0].id, "one");
  const layout = createAlignedMapLayout(restored);
  assert.ok(layout.nodes.some((n) => n.id === taskNodeId("b", "three")));
  assert.equal(layout.nodes.find((n) => n.id === taskNodeId("b", "one"))!.parentId, taskNodeId("b", "three"));
});
test("tasks can move to another category and categories can become nested tasks", () => {
  const map = fixture();
  assert.equal(attachNode(map, task("a", "child"), branch("b")), true);
  assert.ok(map.branches[1].tasks.some((item) => item.id === "child"));
  assert.equal(attachNode(map, branch("a"), branch("b")), true);
  assert.equal(map.branches.length, 1);
  assert.equal(findTask(map.branches[0].tasks, "a")!.title, "A");
  assert.ok(findTask(map.branches[0].tasks, "one"));
  assert.ok(validMap(map));
});
test("dropping a task on the root promotes it without losing completion or children", () => {
  const map = fixture();
  assert.equal(attachNode(map, task("a", "one"), { kind: "root" }), true);
  const promoted = map.branches.at(-1)!;
  assert.equal(promoted.title, "One");
  assert.equal(promoted.tasks[0].done, true);
  assert.equal(promoted.tasks[0].children![0].id, "child");
  assert.ok(validMap(map));
});
test("self attachment, descendant cycles, and excessive depth leave the map unchanged", () => {
  const map = fixture();
  map.branches[1].tasks[0].children = [{ id: "deep", title: "Deep", done: false, children: [{ id: "deeper", title: "Deeper", done: false }] }];
  const before = structuredClone(map);
  for (const [source, target] of [
    [task("a", "one"), task("a", "one")],
    [task("a", "one"), task("a", "child")],
    [branch("a"), task("a", "child")],
    [{ kind: "root" }, branch("a")],
    [task("a", "one"), task("b", "deeper")],
  ] as [TreeNodeRef, TreeNodeRef][]) {
    assert.equal(attachNode(map, source, target), false);
    assert.deepEqual(map, before);
  }
});
test("duplicate task IDs in the destination cannot corrupt connections", () => {
  const map = fixture();
  map.branches[1].tasks.push({ id: "child", title: "Different child", done: false });
  assert.equal(canAttachNode(map, task("a", "one"), branch("b")), false);
});
test("drop targeting accounts for nested offsets and excludes descendants", () => {
  const map = fixture(); map.branches[1].collapsed = false;
  const { nodes } = createAlignedMapLayout(map);
  const source = nodes.find((n) => n.id === taskNodeId("a", "two"))!;
  const target = nodes.find((n) => n.id === taskNodeId("b", "three"))!;
  const parent = nodes.find((n) => n.id === source.parentId)!;
  const targetParent = nodes.find((n) => n.id === target.parentId)!;
  const moved = { ...source, position: {
    x: targetParent.position.x + target.position.x - parent.position.x,
    y: targetParent.position.y + target.position.y - parent.position.y,
  } };
  assert.equal(findAttachTarget(map, moved, nodes)?.id, target.id);
});
test("attachment and realignment undo and redo in one step", () => {
  const map = fixture(); useMap.getState().setInitial(map);
  useMap.getState().change((m) => { attachNode(m, task("a", "two"), task("b", "three")); alignMapNodes(m); });
  const result = structuredClone(useMap.getState().map);
  useMap.getState().undo(); assert.deepEqual(useMap.getState().map, map);
  useMap.getState().redo(); assert.deepEqual(useMap.getState().map, result);
});
