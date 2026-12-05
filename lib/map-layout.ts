import type { Edge, Node } from "@xyflow/react";
import {
  attachedBranches,
  isTaskComplete,
  findTask,
  type Branch,
  type MindMap,
  type Task,
} from "./model";
export type LayoutData = {
  branch?: Branch;
  task?: Task;
  map?: MindMap;
  text?: string;
  direction?: "left" | "right";
};
export type Point = { x: number; y: number };
export const taskNodeId = (branchId: string, taskId: string) =>
  `task:${encodeURIComponent(branchId)}:${encodeURIComponent(taskId)}`;
/** Existing JSON positions describe the old cluster's origin. Keep its visible cards in place. */
export function categoryOffset(branch: Branch): Point {
  return {
    x: branch.side === "left" ? 233 : 0,
    y: Math.max(110, (branch.tasks.length + 1) * 43) / 2 - 40,
  };
}
export function createMapLayout(map: MindMap): {
  nodes: Node<LayoutData>[];
  edges: Edge[];
} {
  const nodes: Node<LayoutData>[] = [
    {
      id: "root",
      type: "root",
      position: map.rootPosition,
      width: 320,
      height: 118,
      dragHandle: ".root-node",
      data: { map },
    },
  ];
  const edges: Edge[] = [];
  for (const branch of map.rootCollapsed ? [] : attachedBranches(map)) {
    const offset = categoryOffset(branch);
    nodes.push({
      id: branch.id,
      type: "branch",
      parentId: "root",
      position: {
        x: branch.position.x + offset.x - map.rootPosition.x,
        y: branch.position.y + offset.y - map.rootPosition.y,
      },
      width: 300,
      height: 80,
      dragHandle: ".category",
      data: { branch, direction: branch.side },
    });
    edges.push({
      id: `edge-${branch.id}`,
      source: "root",
      sourceHandle: branch.side,
      target: branch.id,
      style: { stroke: branch.color, strokeWidth: 2.6 },
      selectable: false,
    });
    if (branch.collapsed) continue;
    // Allocate a row for each leaf so expanded subtrees do not overlap.
    const rows = (task: Task): number =>
      !task.collapsed && task.children?.length
        ? task.children.reduce((sum, child) => sum + rows(child), 0)
        : 1;
    let row = 0;
    const addTask = (task: Task, parentId: string, position: Point, inherited = branch.side) => {
      const direction = task.side ?? inherited;
      const id = taskNodeId(branch.id, task.id);
      nodes.push({
        id,
        type: "task",
        parentId,
        position: task.position ?? position,
        width: 300,
        height: 35,
        dragHandle: ".task-row",
        data: { branch, task, direction },
      });
      edges.push({
        id: `edge-${id}`,
        source: parentId,
        sourceHandle: "tasks",
        target: id,
        style: { stroke: branch.color, strokeWidth: 1.5 },
        selectable: false,
      });
      if (task.collapsed) return;
      let childRow = 0;
      for (const child of task.children ?? []) {
        addTask(child, id, {
          x: direction === "left" ? -233 : 233,
          y: childRow * 43,
        }, direction);
        childRow += rows(child);
      }
    };
    for (const task of branch.tasks) {
      addTask(task, branch.id, {
        x: branch.side === "left" ? -233 : 259,
        y: row * 43 - offset.y,
      });
      row += rows(task);
    }

  }
  nodes.push(
    ...map.notes.map((note) => ({
      id: note.id,
      type: "note",
      position: note.position,
      data: { text: note.text },
    })),
  );
  return { nodes, edges: routeMapEdges(nodes, edges) };
}
/** React Flow supplies child positions relative to the parent. Persist the same hierarchy. */
export function persistNodePositions(
  map: MindMap,
  moved: { id: string; position: Point }[],
) {
  const root = moved.find((n) => n.id === "root");
  if (root) {
    const dx = root.position.x - map.rootPosition.x,
      dy = root.position.y - map.rootPosition.y;
    map.rootPosition = { ...root.position };
    for (const b of attachedBranches(map)) {
      b.position = { x: b.position.x + dx, y: b.position.y + dy };
    }
  }
  for (const node of moved) {
    if (node.id === "root") continue;
    const branch = map.branches.find((b) => b.id === node.id);
    if (branch) {
      const offset = categoryOffset(branch);
      branch.position = {
        x: node.position.x + map.rootPosition.x - offset.x,
        y: node.position.y + map.rootPosition.y - offset.y,
      };
      continue;
    }
    let found = false;
    for (const b of map.branches) {
      const taskId = node.id.startsWith(`task:${encodeURIComponent(b.id)}:`)
        ? decodeURIComponent(node.id.slice(`task:${encodeURIComponent(b.id)}:`.length))
        : undefined;
      const task = taskId === undefined ? undefined : findTask(b.tasks, taskId);
      if (task) {
        task.position = { ...node.position };
        found = true;
        break;
      }
    }
    if (found) continue;
    const note = map.notes.find((n) => n.id === node.id);
    if (note) note.position = { ...node.position };
  }
}

/** Choose ports from current canvas positions, including positions during a drag. */
export function routeMapEdges(
  nodes: { id: string; parentId?: string; position: Point; width?: number; measured?: { width?: number } }[],
  edges: Edge[],
): Edge[] {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const points = new Map<string, Point>();
  const absolute = (id: string): Point => {
    const cached = points.get(id);
    if (cached) return cached;
    const node = byId.get(id)!;
    const parent = node.parentId ? absolute(node.parentId) : { x: 0, y: 0 };
    const point = { x: parent.x + node.position.x, y: parent.y + node.position.y };
    points.set(id, point);
    return point;
  };
  return edges.map((edge) => {
    const source = byId.get(edge.source), target = byId.get(edge.target);
    if (!source || !target) return edge;
    const right = absolute(target.id).x + (target.measured?.width ?? target.width ?? 181) / 2 >=
      absolute(source.id).x + (source.measured?.width ?? source.width ?? 181) / 2;
    return { ...edge, sourceHandle: right ? "right" : "left", targetHandle: right ? "left" : "right" };
  });
}

type Size = { width: number; height: number };
type Bounds = Point & Size;
type TreeGroup = { points: Map<string, Point>; bounds: Bounds };
const rowGap = 32;
const columnGap = 88;
const snap = (value: number) => Math.round(value / 8) * 8;
const ceil = (value: number) => Math.ceil(value / 8) * 8;
const overlaps = (a: Bounds, b: Bounds) =>
  a.x < b.x + b.width + rowGap && b.x < a.x + a.width + rowGap &&
  a.y < b.y + b.height + rowGap && b.y < a.y + a.height + rowGap;
function shiftGroup(group: TreeGroup, x: number, y: number) {
  group.bounds.x += x; group.bounds.y += y;
  for (const point of group.points.values()) { point.x += x; point.y += y; }
}
function clearGroup(group: TreeGroup, placed: Bounds[]) {
  if (!placed.some((other) => overlaps(group.bounds, other))) return;
  const target = group.bounds.y;
  const candidates = placed.flatMap((other) => [
    Math.floor((other.y - group.bounds.height - rowGap) / 8) * 8,
    ceil(other.y + other.height + rowGap),
  ]).sort((a, b) => Math.abs(a - target) - Math.abs(b - target) || a - b);
  const y = candidates.find((y) => !placed.some((other) => overlaps({ ...group.bounds, y }, other)))!;
  shiftGroup(group, 0, y - target);
}

/** Tidy each generation into columns, reserving whole subtrees before placing siblings. */
export function alignMapNodes(
  map: MindMap,
  measured: { id: string; measured?: { width?: number; height?: number } }[] = [],
) {
  const { nodes } = createMapLayout(map);
  const sizes = new Map(measured.map((node) => [node.id, node.measured]));
  const children = new Map<string, typeof nodes>();
  for (const node of nodes) {
    if (!node.parentId) continue;
    const siblings = children.get(node.parentId) ?? [];
    siblings.push(node); children.set(node.parentId, siblings);
  }
  const build = (node: (typeof nodes)[number]): TreeGroup => {
    const size = sizes.get(node.id);
    const width = ceil(size?.width ?? node.width ?? 220);
    const height = ceil(size?.height ?? node.height ?? 232);
    const own: Bounds = { x: 0, y: 0, width, height };
    const group: TreeGroup = { points: new Map([[node.id, { x: 0, y: 0 }]]), bounds: { ...own } };
    const placed = [own];
    for (const direction of ["left", "right"] as const) {
      const descendants = (children.get(node.id) ?? []).filter((child) => child.data.direction === direction)
        .map((child) => ({ child, group: build(child) }));
      const total = descendants.reduce((sum, child) => sum + child.group.bounds.height, 0) + Math.max(0, descendants.length - 1) * rowGap;
      let y = snap((height - total) / 2);
      for (const { child, group: subtree } of descendants) {
        const childWidth = ceil(sizes.get(child.id)?.width ?? child.width ?? 181);
        const x = direction === "right" ? width + columnGap : -childWidth - columnGap;
        shiftGroup(subtree, x, y - subtree.bounds.y);
        clearGroup(subtree, placed);
        placed.push({ ...subtree.bounds });
        y = subtree.bounds.y + subtree.bounds.height + rowGap;
        for (const [id, point] of subtree.points) group.points.set(id, point);
      }
    }
    const left = Math.min(...placed.map((box) => box.x));
    const top = Math.min(...placed.map((box) => box.y));
    group.bounds = { x: left, y: top,
      width: Math.max(...placed.map((box) => box.x + box.width)) - left,
      height: Math.max(...placed.map((box) => box.y + box.height)) - top };
    return group;
  };
  const root = build(nodes[0]);
  shiftGroup(root, map.rootPosition.x, map.rootPosition.y);
  const placed = [{ ...root.bounds }];
  for (const node of nodes.filter((node) => node.type === "note")) {
    const size = sizes.get(node.id);
    const note: TreeGroup = { points: new Map([[node.id, { ...node.position }]]),
      bounds: { ...node.position, width: ceil(size?.width ?? 220), height: ceil(size?.height ?? 232) } };
    clearGroup(note, placed); placed.push({ ...note.bounds });
    root.points.set(node.id, note.points.get(node.id)!);
  }
  persistNodePositions(map, nodes.map((node) => {
    const point = root.points.get(node.id)!;
    const parent = node.parentId ? root.points.get(node.parentId)! : { x: 0, y: 0 };
    return { id: node.id, position: { x: point.x - parent.x, y: point.y - parent.y } };
  }));
}

/** Every render uses the same tidy layout, including after additions and expansion. */
export function createAlignedMapLayout(map: MindMap) {
  const aligned = structuredClone(map);
  alignMapNodes(aligned);
  return createMapLayout(aligned);
}

/** Shared maps show the same connected child nodes as the editor. */
export function createSharedMapLayout(map: MindMap) {
  return createAlignedMapLayout(map);
}

/** A drop changes side and sibling order; the tree then settles back into columns. */
export function settleNodeDrop(
  map: MindMap,
  moved: { id: string; position: Point }[],
  measured: { id: string; measured?: { width?: number; height?: number } }[] = [],
) {
  alignMapNodes(map, measured);
  persistNodePositions(map, moved);
  const { nodes } = createMapLayout(map);
  const byId = new Map(nodes.map((node) => [node.id, node]));
  for (const move of moved) {
    const node = byId.get(move.id);
    if (!node?.parentId) continue;
    const parent = byId.get(node.parentId)!;
    const direction = move.position.x + (node.width ?? 181) / 2 >= (parent.width ?? 207) / 2 ? "right" : "left";
    const branch = node.data.branch!;
    if (node.type === "branch") branch.side = direction;
    else if (node.data.task) node.data.task.side = direction;
    const siblings = node.type === "branch" ? map.branches : (() => {
      if (parent.type === "branch") return branch.tasks;
      return parent.data.task!.children!;
    })();
    const positions = new Map(nodes.filter((item) => item.parentId === node.parentId)
      .map((item) => [item.data.task?.id ?? item.id, item.position.y]));
    siblings.sort((a, b) => (positions.get(a.id) ?? 0) - (positions.get(b.id) ?? 0));
  }
  map.rootPosition = { x: snap(map.rootPosition.x), y: snap(map.rootPosition.y) };
  alignMapNodes(map, measured);
}
