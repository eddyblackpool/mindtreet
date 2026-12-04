import { attachedBranches, findTask, uid, validMap, type MindMap, type Task } from "./model";
export type TreeNodeRef = { kind: "root" } | { kind: "branch"; branch: string } | { kind: "task"; branch: string; task: string };
function same(a: TreeNodeRef, b: TreeNodeRef) {
  return a.kind === b.kind && (a.kind === "root" || (b.kind !== "root" && a.branch === b.branch &&
    (a.kind !== "task" || (b.kind === "task" && a.task === b.task))));
}
function apply(map: MindMap, source: TreeNodeRef, target: TreeNodeRef): boolean {
  if (source.kind === "root" || same(source, target)) return false;
  const sourceBranch = attachedBranches(map).find((b) => b.id === source.branch);
  const targetBranch = target.kind !== "root" ? attachedBranches(map).find((b) => b.id === target.branch) : undefined;
  const task = source.kind === "task" ? findTask(sourceBranch?.tasks ?? [], source.task) : undefined;
  if (!sourceBranch || (source.kind === "task" && !task) || (target.kind !== "root" && !targetBranch)) return false;
  const parent = target.kind === "task" ? findTask(targetBranch!.tasks, target.task) : undefined;
  if (target.kind === "task" && !parent) return false;
  if (source.kind === "branch" && (target.kind === "root" || targetBranch === sourceBranch)) return false;
  if (task && parent && findTask([task], parent.id)) return false;
  const incoming: Task = task ?? {
    createdAt: sourceBranch.createdAt, id: sourceBranch.id, title: sourceBranch.title, done: false, children: sourceBranch.tasks,
    description: sourceBranch.description, attachments: sourceBranch.attachments,
  };
  // A branch uses task IDs in its node keys. Reject collisions before moving anything.
  if (targetBranch && targetBranch !== sourceBranch) {
    const duplicate = (item: Task): boolean => !!findTask(targetBranch.tasks, item.id) || !!item.children?.some(duplicate);
    if (duplicate(incoming)) return false;
  }
  if (task && target.kind === "branch" && sourceBranch === targetBranch && sourceBranch.tasks.includes(task)) return false;
  if (task && parent?.children?.includes(task)) return false;
  if (source.kind === "branch") map.branches.splice(map.branches.indexOf(sourceBranch), 1);
  else {
    const detach = (items: Task[]): boolean => {
      const index = items.indexOf(task!);
      if (index >= 0) { items.splice(index, 1); return true; }
      return items.some((item) => item.children && detach(item.children));
    };
    detach(sourceBranch.tasks);
  }
  delete incoming.position;
  delete incoming.side;
  if (target.kind === "root") {
    map.branches.push({
      id: map.branches.some((b) => b.id === incoming.id) ? uid() : incoming.id,
      title: incoming.title, description: incoming.description, attachments: incoming.attachments,
      tasks: [incoming], color: sourceBranch.color, icon: sourceBranch.icon,
      side: sourceBranch.side, position: { ...sourceBranch.position }, collapsed: false, archived: false,
    });
  } else {
    const children = parent ? (parent.children ??= []) : targetBranch!.tasks;
    children.push(incoming);
    if (parent) parent.collapsed = false;
    targetBranch!.collapsed = false;
  }
  return true;
}
export function canAttachNode(map: MindMap, source: TreeNodeRef, target: TreeNodeRef): boolean {
  const copy = structuredClone(map);
  return apply(copy, source, target) && validMap(copy);
}
/** Move the complete subtree atomically; invalid targets leave the map untouched. */
export function attachNode(map: MindMap, source: TreeNodeRef, target: TreeNodeRef): boolean {
  if (!canAttachNode(map, source, target)) return false;
  return apply(map, source, target);
}

type DragNode = {
  id: string; type?: string; parentId?: string; position: { x: number; y: number };
  width?: number; height?: number; measured?: { width?: number; height?: number };
  data: { branch?: { id: string }; task?: { id: string } };
};
export function treeNodeRef(node: DragNode): TreeNodeRef | null {
  if (node.type === "root") return { kind: "root" };
  if (!node.data.branch) return null;
  if (node.type === "branch") return { kind: "branch", branch: node.data.branch.id };
  if (node.type === "task" && node.data.task) return { kind: "task", branch: node.data.branch.id, task: node.data.task.id };
  return null;
}
/** Use canvas coordinates so zoom and nested parent offsets cannot change the target. */
export function findAttachTarget(map: MindMap, source: DragNode, nodes: DragNode[]): DragNode | undefined {
  const reference = treeNodeRef(source);
  if (!reference || reference.kind === "root") return;
  const byId = new Map(nodes.map((node) => [node.id, node]));
  byId.set(source.id, source);
  const absolute = (node: DragNode): { x: number; y: number } => {
    const parent = node.parentId && byId.get(node.parentId);
    const origin = parent ? absolute(parent) : { x: 0, y: 0 };
    return { x: origin.x + node.position.x, y: origin.y + node.position.y };
  };
  const origin = absolute(source);
  const center = { x: origin.x + (source.measured?.width ?? source.width ?? 181) / 2,
    y: origin.y + (source.measured?.height ?? source.height ?? 35) / 2 };
  return nodes.filter((node) => node.id !== source.id).map((node) => {
    const position = absolute(node);
    const width = node.measured?.width ?? node.width ?? 181;
    const height = node.measured?.height ?? node.height ?? 35;
    return { node, position, width, height, distance: Math.hypot(center.x - position.x - width / 2, center.y - position.y - height / 2) };
  }).filter(({ position, width, height }) => center.x >= position.x - 12 && center.x <= position.x + width + 12 &&
    center.y >= position.y - 12 && center.y <= position.y + height + 12)
    .sort((a, b) => a.distance - b.distance)
    .find(({ node }) => { const target = treeNodeRef(node); return target && canAttachNode(map, reference, target); })?.node;
}
