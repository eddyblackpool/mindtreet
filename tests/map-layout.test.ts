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
test("collapsing the root hides branches and tasks and expanding restores them", () => {
  const map = fixture();
  const expanded = createMapLayout(map);
  map.rootCollapsed = true;
  const collapsed = createMapLayout(map);
  assert.deepEqual(collapsed.nodes.map((node) => node.id), ["root"]);
  assert.deepEqual(collapsed.edges, []);
  assert.ok(validMap(JSON.parse(JSON.stringify(map))));
  map.rootCollapsed = false;
  assert.deepEqual(createMapLayout(map), expanded);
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

test("nested steps become connected child nodes with room for sibling subtrees", () => {
  const map = fixture();
  map.branches[0].tasks[0].children = [
    { id: "step", title: "Step", done: false, children: [
      { id: "leaf", title: "Leaf", done: true },
      { id: "leaf-two", title: "Another leaf", done: false },
    ] },
    { id: "next-step", title: "Next step", done: false },
  ];
  const { nodes, edges } = createMapLayout(map);
  const stepId = taskNodeId("work", "step");
  const leafId = taskNodeId("work", "leaf");
  assert.equal(nodes.find((n) => n.id === stepId)!.parentId, taskNodeId("work", "one"));
  assert.equal(nodes.find((n) => n.id === leafId)!.parentId, stepId);
  assert.ok(edges.some((e) => e.source === stepId && e.target === leafId));
  assert.equal(nodes.find((n) => n.id === taskNodeId("work", "next-step"))!.position.y, 86);
  assert.equal(nodes.find((n) => n.id === taskNodeId("work", "two"))!.position.y, 129 - 24.5);
  persistNodePositions(map, [{ id: leafId, position: { x: -270, y: 60 } }]);
  const restored = JSON.parse(JSON.stringify(map));
  assert.ok(validMap(restored));
  assert.deepEqual(createMapLayout(restored).nodes.find((n) => n.id === leafId)!.position, { x: -270, y: 60 });
});

import { settleNodeDrop } from "../lib/map-layout";
function assertClear(map: MindMap) {
  const { nodes } = createMapLayout(map);
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i], p = world(map, a.id);
    for (const b of nodes.slice(i + 1)) {
      const q = world(map, b.id);
      assert.ok(
        p.x + (a.width ?? 220) + 16 <= q.x ||
        q.x + (b.width ?? 220) + 16 <= p.x ||
        p.y + (a.height ?? 232) + 16 <= q.y ||
        q.y + (b.height ?? 232) + 16 <= p.y,
        `${a.id} overlaps ${b.id}`,
      );
    }
  }
}
test("dropping a task into an occupied spot keeps the drop and clears surrounding cards", () => {
  const map = fixture();
  const second = createMapLayout(map).nodes.find((n) => n.id === taskNodeId("work", "two"))!;
  settleNodeDrop(map, [{ id: taskNodeId("work", "one"), position: second.position }]);
  assertClear(map);
  const dropped = world(map, taskNodeId("work", "one"));
  assert.ok(dropped.x % 8 === 0);
  assert.ok(dropped.y % 8 === 0);
  assert.ok(validMap(JSON.parse(JSON.stringify(map))));
});
test("repeated branch and task drops settle nested trees and notes without overlaps", () => {
  const map = fixture();
  map.branches[0].tasks[0].children = [
    { id: "child", title: "Child", done: false },
  ];
  map.branches.push({ ...structuredClone(map.branches[0]), id: "other", side: "right" });
  map.notes.push({ id: "note", text: "Note", position: { x: 540, y: 300 } });
  for (const id of ["work", "other", taskNodeId("work", "one"), "note", "root"]) {
    settleNodeDrop(map, [{ id, position: { x: 0, y: 0 } }]);
    assertClear(map);
  }
});
test("a drop and the displaced cards undo and redo together", () => {
  const map = fixture();
  useMap.getState().setInitial(map);
  useMap.getState().change((m) => settleNodeDrop(m, [
    { id: taskNodeId("work", "one"), position: { x: -233, y: 20 } },
  ]));
  const result = structuredClone(useMap.getState().map);
  assertClear(result!);
  useMap.getState().undo();
  assert.deepEqual(useMap.getState().map, map);
  useMap.getState().redo();
  assert.deepEqual(useMap.getState().map, result);
});

test("collision resolution moves a child subtree together instead of splitting its siblings", () => {
  const map = fixture();
  map.branches[0].tasks[0].children = [
    { id: "child-a", title: "A", done: false },
    { id: "child-b", title: "B", done: false },
  ];
  settleNodeDrop(map, []);
  const ids = ["one", "child-a", "child-b"].map((id) => taskNodeId("work", id));
  const before = ids.map((id) => world(map, id));
  map.notes.push({ id: "obstacle", text: "Obstacle", position: { ...before[1] } });
  settleNodeDrop(map, [{ id: "obstacle", position: before[1] }]);
  const after = ids.map((id) => world(map, id));
  for (let i = 1; i < ids.length; i++) {
    assert.deepEqual(
      { x: after[i].x - after[0].x, y: after[i].y - after[0].y },
      { x: before[i].x - before[0].x, y: before[i].y - before[0].y },
      "children must retain their positions within the displaced subtree",
    );
  }
  assertClear(map);
});

test("moving a left branch across the root switches its direction and connection", () => {
  const map = fixture();
  settleNodeDrop(map, [{ id: "work", position: { x: 500, y: 0 } }]);
  assert.equal(map.branches[0].side, "right");
  const edge = createMapLayout(map).edges.find((e) => e.target === "work")!;
  assert.equal(edge.sourceHandle, "right");
  assert.equal(edge.targetHandle, "left");
  assertClear(map);
});
test("moving a child across its parent reconnects on the right and aligns its siblings", () => {
  const map = fixture();
  settleNodeDrop(map, [{ id: taskNodeId("work", "one"), position: { x: 450, y: 71 } }]);
  const { nodes, edges } = createMapLayout(map);
  const edge = edges.find((e) => e.target === taskNodeId("work", "one"))!;
  assert.equal(edge.sourceHandle, "right");
  assert.equal(edge.targetHandle, "left");
  assertClear(map);
  settleNodeDrop(map, [{ id: taskNodeId("work", "two"), position: { x: 600, y: 200 } }]);
  const aligned = createMapLayout(map).nodes.filter((n) => n.parentId === "work");
  assert.equal(aligned[0].position.x, aligned[1].position.x);
});

import { createSharedMapLayout, createAlignedMapLayout, alignMapNodes, routeMapEdges } from "../lib/map-layout";
test("connections switch ports during a drag before positions are saved", () => {
  const { nodes, edges } = createAlignedMapLayout(fixture());
  const branch = nodes.find((node) => node.id === "work")!;
  branch.position.x = 500;
  const routed = routeMapEdges(nodes, edges).find((edge) => edge.target === "work")!;
  assert.equal(routed.sourceHandle, "right");
  assert.equal(routed.targetHandle, "left");
});
test("automatic layout is stable, parent-first, and reflows additions without changing content", () => {
  const map = fixture();
  const original = structuredClone(map);
  const layout = createAlignedMapLayout(map);
  assert.deepEqual(map, original);
  for (const node of layout.nodes.filter((node) => node.type === "task")) {
    const parent = layout.nodes.find((item) => item.id === node.parentId)!;
    assert.ok(node.position.x + node.width! < 0 || node.position.x > parent.width!);
  }
  alignMapNodes(map);
  const first = structuredClone(map);
  alignMapNodes(map);
  assert.deepEqual(map, first);
  map.branches[0].tasks.push({ id: "added", title: "Added", done: false });
  alignMapNodes(map);
  assertClear(map);
});
test("mixed directions and expanded nested subtrees never overlap", () => {
  for (let variant = 0; variant < 24; variant++) {
    const map = fixture();
    for (let b = 0; b < 4; b++) {
      const branch = structuredClone(map.branches[0]);
      branch.id = `branch-${b}`;
      branch.side = b % 2 ? "left" : "right";
      branch.tasks = Array.from({ length: 3 }, (_, i) => ({
        id: `task-${i}`, title: `Task ${i}`, done: false,
        side: (variant + i) % 2 ? "left" as const : "right" as const,
        children: Array.from({ length: 3 }, (_, j) => ({
          id: `child-${i}-${j}`, title: "Child", done: false,
          side: (variant + i + j) % 3 ? "left" as const : "right" as const,
          children: [{ id: `leaf-${i}-${j}`, title: "Leaf", done: false }],
        })),
      }));
      map.branches.push(branch);
    }
    alignMapNodes(map);
    assertClear(map);
    const before = structuredClone(map);
    alignMapNodes(map);
    assert.deepEqual(map, before);
  }
});

test("collapsed subtasks survive saving and hide descendants until expanded", () => {
  const map = fixture();
  const parent = map.branches[0].tasks[0];
  parent.collapsed = true;
  parent.children = [{ id: "child", title: "Child", done: false, collapsed: true,
    children: [{ id: "grandchild", title: "Grandchild", done: false }] }];
  const restored: MindMap = JSON.parse(JSON.stringify(map));
  assert.ok(validMap(restored));
  const visible = () => createAlignedMapLayout(restored).nodes.map((node) => node.id);
  assert.ok(visible().includes(taskNodeId("work", "one")));
  assert.ok(!visible().includes(taskNodeId("work", "child")));
  restored.branches[0].tasks[0].collapsed = false;
  assert.ok(visible().includes(taskNodeId("work", "child")));
  assert.ok(!visible().includes(taskNodeId("work", "grandchild")));
  restored.branches[0].tasks[0].children![0].collapsed = false;
  assert.ok(visible().includes(taskNodeId("work", "grandchild")));
});
