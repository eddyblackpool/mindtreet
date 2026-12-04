import { findTask, validMap, type MindMap, type Task } from "./model";

export type ListItem = { branch: string; task?: string };
export type ListPlacement = "before" | "after" | "inside";

function taskContainer(tasks: Task[], id: string): Task[] | undefined {
  if (tasks.some((task) => task.id === id)) return tasks;
  for (const task of tasks) {
    const found = taskContainer(task.children ?? [], id);
    if (found) return found;
  }
}

function apply(map: MindMap, source: ListItem, target: ListItem, placement: ListPlacement): boolean {
  const from = map.branches.find((branch) => branch.id === source.branch && !branch.archived && !branch.detached);
  const to = map.branches.find((branch) => branch.id === target.branch && !branch.archived && !branch.detached);
  if (!from || !to) return false;
  if (!source.task) {
    if (target.task || from === to || placement === "inside") return false;
    map.branches.splice(map.branches.indexOf(from), 1);
    map.branches.splice(map.branches.indexOf(to) + (placement === "after" ? 1 : 0), 0, from);
    return true;
  }
  const siblings = taskContainer(from.tasks, source.task);
  const incoming = siblings?.find((task) => task.id === source.task);
  const anchor = target.task ? findTask(to.tasks, target.task) : undefined;
  if (!siblings || !incoming || (target.task && !anchor)) return false;
  // Moving onto any descendant would create a cycle or orphan the subtree.
  if (anchor && findTask([incoming], anchor.id)) return false;
  if (from !== to) {
    const duplicate = (task: Task): boolean => !!findTask(to.tasks, task.id) || !!task.children?.some(duplicate);
    if (duplicate(incoming)) return false;
  }
  if (!anchor && placement !== "inside") return false;
  const destination = anchor
    ? placement === "inside" ? (anchor.children ??= []) : taskContainer(to.tasks, anchor.id)!
    : to.tasks;
  siblings.splice(siblings.indexOf(incoming), 1);
  const index = placement === "inside" ? destination.length : destination.indexOf(anchor!) + (placement === "after" ? 1 : 0);
  destination.splice(index, 0, incoming);
  if (anchor && placement === "inside") anchor.collapsed = false;
  to.collapsed = false;
  delete incoming.position;
  delete incoming.side;
  return true;
}

/** Commit a complete subtree move only after validating the resulting document. */
export function moveListItem(map: MindMap, source: ListItem, target: ListItem, placement: ListPlacement): boolean {
  const next = structuredClone(map);
  if (!apply(next, source, target, placement) || !validMap(next) || JSON.stringify(next) === JSON.stringify(map)) return false;
  map.branches = next.branches;
  return true;
}

export function adjacentListItem(map: MindMap, source: ListItem, direction: -1 | 1): ListItem | undefined {
  const branch = map.branches.find((item) => item.id === source.branch);
  if (!branch) return;
  if (!source.task) {
    const branches = map.branches.filter((item) => !item.archived && !item.detached);
    const neighbor = branches[branches.indexOf(branch) + direction];
    return neighbor ? { branch: neighbor.id } : undefined;
  }
  const siblings = taskContainer(branch.tasks, source.task);
  const neighbor = siblings?.[siblings.findIndex((item) => item.id === source.task) + direction];
  return neighbor ? { branch: branch.id, task: neighbor.id } : undefined;
}
