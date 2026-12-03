import type { Edge, Node } from "@xyflow/react";
import {
  attachedBranches,
  type Branch,
  type MindMap,
  type Task,
} from "./model";
export type LayoutData = {
  branch?: Branch;
  task?: Task;
  map?: MindMap;
  text?: string;
};
export type Point = { x: number; y: number };
export const taskNodeId = (branchId: string, taskId: string) =>
  `task:${encodeURIComponent(branchId)}:${encodeURIComponent(taskId)}`;
const addTaskNodeId = (branchId: string) =>
  `add-task:${encodeURIComponent(branchId)}`;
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
      width: 252,
      height: 118,
      dragHandle: ".root-node",
      data: { map },
    },
  ];
  const edges: Edge[] = [];
  for (const branch of attachedBranches(map)) {
    const offset = categoryOffset(branch);
    nodes.push({
      id: branch.id,
      type: "branch",
      parentId: "root",
      position: {
        x: branch.position.x + offset.x - map.rootPosition.x,
        y: branch.position.y + offset.y - map.rootPosition.y,
      },
      width: 207,
      height: 80,
      dragHandle: ".category",
      data: { branch },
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
    for (const [index, task] of branch.tasks.entries()) {
      const id = taskNodeId(branch.id, task.id);
      nodes.push({
        id,
        type: "task",
        parentId: branch.id,
        position: task.position ?? {
          x: branch.side === "left" ? -233 : 259,
          y: index * 43 - offset.y,
        },
        width: 181,
        height: 35,
        dragHandle: ".task-row",
        data: { branch, task },
      });
      edges.push({
        id: `edge-${id}`,
        source: branch.id,
        sourceHandle: "tasks",
        target: id,
        style: { stroke: branch.color, strokeWidth: 1.5 },
        selectable: false,
      });
    }
    const id = addTaskNodeId(branch.id);
    nodes.push({
      id,
      type: "addTask",
      parentId: branch.id,
      position: {
        x: branch.side === "left" ? -233 : 259,
        y: branch.tasks.length * 43 - offset.y,
      },
      width: 110,
      height: 35,
      draggable: false,
      selectable: false,
      data: { branch },
    });
    edges.push({
      id: `edge-${id}`,
      source: branch.id,
      sourceHandle: "tasks",
      target: id,
      style: { stroke: branch.color, strokeWidth: 1.5 },
      selectable: false,
    });
  }
  nodes.push(
    ...map.notes.map((note) => ({
      id: note.id,
      type: "note",
      position: note.position,
      data: { text: note.text },
    })),
  );
  return { nodes, edges };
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
      const task = b.tasks.find((t) => taskNodeId(b.id, t.id) === node.id);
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
