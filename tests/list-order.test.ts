import test from "node:test";
import assert from "node:assert/strict";
import { adjacentListItem, moveListItem } from "../lib/list-order";
import { appendTask, taskAddError, findTask, validMap, type MindMap } from "../lib/model";
import { createAlignedMapLayout, taskNodeId } from "../lib/map-layout";
import { useMap } from "../lib/store";

function fixture(): MindMap {
  return {
    title: "Project", rootPosition: { x: 0, y: 0 }, notes: [],
    branches: ["a", "b", "c"].map((id) => ({
      id, title: id, color: "#123456", icon: "leaf", side: "right", position: { x: 400, y: 0 }, collapsed: false, archived: false,
      tasks: [{ id: `${id}-1`, title: "Parent", done: false, description: "Keep me", children: [{ id: `${id}-child`, title: "Child", done: true }] }, { id: `${id}-2`, title: "Second", done: false }],
    })),
  };
}

test("adding subtasks targets the correct parent, reveals ancestors and preserves nesting on reload", () => {
  const map = fixture();
  const branch = map.branches[0];
  branch.collapsed = true;
  branch.tasks[0].collapsed = true;
  branch.tasks[0].children![0].collapsed = true;
  map.rootCollapsed = true;
  const task = { id: "new-child", title: "New subtask", done: false, tags: ["Work"] };
  assert.ok(appendTask(map, "a", task, "a-child"));
  assert.equal(branch.collapsed, false);
  assert.equal(branch.tasks[0].collapsed, false);
  assert.equal(branch.tasks[0].children![0].collapsed, false);
  assert.equal(map.rootCollapsed, false);
  assert.deepEqual(findTask(branch.tasks, "a-child")?.children, [task]);
  assert.ok(appendTask(map, "a", { id: "deeper", title: "Another subtask", done: false }, task.id));
  assert.ok(validMap(map));
  const reloaded = JSON.parse(JSON.stringify(map)) as MindMap;
  const layout = createAlignedMapLayout(reloaded);
  assert.equal(layout.nodes.find((node) => node.id === taskNodeId("a", task.id))?.parentId, taskNodeId("a", "a-child"));
  const before = structuredClone(map);
  assert.match(taskAddError(branch, "deeper")!, /four levels/);
  assert.equal(appendTask(map, "a", { id: "too-deep", title: "Too deep", done: false }, "deeper"), false);
  assert.equal(appendTask(map, "b", task, "a-child"), false);
  assert.deepEqual(map, before);
});

test("sections reorder with all tasks intact and map follows the new order", () => {
  const map = fixture();
  const original = structuredClone(map.branches[2]);
  assert.ok(moveListItem(map, { branch: "c" }, { branch: "a" }, "before"));
  assert.deepEqual(map.branches.map((branch) => branch.id), ["c", "a", "b"]);
  assert.deepEqual(map.branches[0], original);
  const layout = createAlignedMapLayout(map);
  assert.ok(layout.nodes.find((node) => node.id === "c")!.position.y < layout.nodes.find((node) => node.id === "a")!.position.y);
});

test("tasks reorder before and after siblings without losing descendants or content", () => {
  const map = fixture();
  assert.ok(moveListItem(map, { branch: "a", task: "a-1" }, { branch: "a", task: "a-2" }, "after"));
  assert.deepEqual(map.branches[0].tasks.map((task) => task.id), ["a-2", "a-1"]);
  assert.equal(map.branches[0].tasks[1].children![0].done, true);
  assert.equal(map.branches[0].tasks[1].description, "Keep me");
  assert.ok(moveListItem(map, { branch: "a", task: "a-1" }, { branch: "a", task: "a-2" }, "before"));
  assert.deepEqual(map.branches[0].tasks.map((task) => task.id), ["a-1", "a-2"]);
});

test("move a subtree across sections, nest it, and promote a child to section level", () => {
  const map = fixture();
  assert.ok(moveListItem(map, { branch: "a", task: "a-1" }, { branch: "b", task: "b-2" }, "inside"));
  assert.equal(findTask(map.branches[0].tasks, "a-1"), undefined);
  assert.equal(findTask(map.branches[1].tasks, "b-2")!.children![0].id, "a-1");
  const layout = createAlignedMapLayout(map);
  assert.equal(layout.nodes.find((node) => node.id === taskNodeId("b", "a-1"))!.parentId, taskNodeId("b", "b-2"));
  assert.ok(moveListItem(map, { branch: "b", task: "a-child" }, { branch: "c" }, "inside"));
  assert.equal(map.branches[2].tasks.at(-1)!.id, "a-child");
  assert.ok(validMap(JSON.parse(JSON.stringify(map))));
});

test("cycles, self drops, excessive nesting, and duplicate IDs leave data untouched", () => {
  for (const mode of ["cycle", "self", "depth", "duplicate"] as const) {
    const map = fixture();
    if (mode === "duplicate") map.branches[1].tasks.push({ id: "a-1", title: "Collision", done: false });
    if (mode === "depth") map.branches[1].tasks[0].children![0].children = [{ id: "deep", title: "Deep", done: false }];
    const before = structuredClone(map);
    const target = mode === "cycle" ? { branch: "a", task: "a-child" } : mode === "self" ? { branch: "a", task: "a-1" } : mode === "depth" ? { branch: "b", task: "deep" } : { branch: "b" };
    assert.equal(moveListItem(map, { branch: "a", task: "a-1" }, target, "inside"), false);
    assert.deepEqual(map, before);
  }
});

test("keyboard neighbors respect hierarchy and hidden sections; moves undo and redo together", () => {
  const map = fixture();
  map.branches[1].archived = true;
  assert.deepEqual(adjacentListItem(map, { branch: "a" }, 1), { branch: "c" });
  assert.equal(adjacentListItem(map, { branch: "a", task: "a-child" }, 1), undefined);
  assert.deepEqual(adjacentListItem(map, { branch: "a", task: "a-2" }, -1), { branch: "a", task: "a-1" });
  useMap.getState().setInitial(map);
  useMap.getState().change((draft) => { moveListItem(draft, { branch: "a", task: "a-1" }, { branch: "c" }, "inside"); });
  const moved = structuredClone(useMap.getState().map);
  useMap.getState().undo();
  assert.deepEqual(useMap.getState().map, map);
  useMap.getState().redo();
  assert.deepEqual(useMap.getState().map, moved);
});
