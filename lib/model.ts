export type NodeAttachment = {
  id: string;
  name: string;
  type: string;
  size: number;
};
export type NodeContent = {
  createdAt?: string;
  description?: string;
  attachments?: NodeAttachment[];
};
export type TaskStatus = "todo" | "in-progress" | "blocked" | "done";
export const taskStatuses: Record<TaskStatus, string> = { todo: "Todo", "in-progress": "In progress", blocked: "Blocked", done: "Done" };
export type Task = NodeContent & {
  tags?: string[];
  status?: Exclude<TaskStatus, "done">;
  id: string;
  title: string;
  done: boolean;
  collapsed?: boolean;
  side?: "left" | "right";
  children?: Task[];
  position?: { x: number; y: number };
};
export type Branch = NodeContent & {
  id: string;
  title: string;
  color: string;
  icon: string;
  side: "left" | "right";
  position: { x: number; y: number };
  tasks: Task[];
  collapsed: boolean;
  archived: boolean;
  detached?: boolean;
};
export type Note = {
  id: string;
  text: string;
  position: { x: number; y: number };
};
export type MindMap = NodeContent & {
  title: string;
  workspaceName?: string;
  branches: Branch[];
  notes: Note[];
  rootPosition: { x: number; y: number };
  rootCollapsed?: boolean;
};
export function countTasks(tasks: Task[]): { done: number; total: number } {
  return tasks.reduce(
    (n, task) => {
      const c = task.children?.length
        ? countTasks(task.children)
        : { done: task.done ? 1 : 0, total: 1 };
      return { done: n.done + c.done, total: n.total + c.total };
    },
    { done: 0, total: 0 },
  );
}
export const percent = (done: number, total: number) =>
  total ? Math.round((done / total) * 100) : 0;
export const uid = () => crypto.randomUUID();
export function validMap(value: unknown): value is MindMap {
  const obj = (v: unknown): v is Record<string, unknown> =>
    !!v && typeof v === "object" && !Array.isArray(v);
  const str = (v: unknown) => typeof v === "string" && v.length <= 2000;
  const pos = (v: unknown) =>
    obj(v) &&
    typeof v.x === "number" &&
    Number.isFinite(v.x) &&
    typeof v.y === "number" &&
    Number.isFinite(v.y);
  const content = (v: Record<string, unknown>) =>
    (v.createdAt === undefined || (typeof v.createdAt === "string" && Number.isFinite(Date.parse(v.createdAt)))) &&
    (v.description === undefined || (typeof v.description === "string" && v.description.length <= 50_000)) &&
    (v.attachments === undefined || (Array.isArray(v.attachments) && v.attachments.length <= 20 &&
      v.attachments.every((a) => obj(a) && typeof a.id === "string" &&
        /^[0-9a-f-]{36}$/.test(a.id) && str(a.name) && typeof a.type === "string" &&
        a.type.length <= 200 && typeof a.size === "number" && Number.isInteger(a.size) &&
        a.size > 0 && a.size <= 3_000_000)));
  const task = (v: unknown, depth = 0): boolean =>
    obj(v) &&
    content(v) &&
    str(v.id) &&
    str(v.title) &&
    typeof v.done === "boolean" &&
    (v.status === undefined || v.status === "todo" || v.status === "in-progress" || v.status === "blocked") &&
    (v.tags === undefined || (Array.isArray(v.tags) && v.tags.length <= 20 && v.tags.every((tag) => typeof tag === "string" && tag.trim().length > 0 && tag.length <= 40))) &&
    (v.collapsed === undefined || typeof v.collapsed === "boolean") &&
    (v.side === undefined || v.side === "left" || v.side === "right") &&
    (v.position === undefined || pos(v.position)) &&
    (v.children === undefined ||
      (depth < 3 &&
        Array.isArray(v.children) &&
        v.children.length <= 100 &&
        v.children.every((t) => task(t, depth + 1))));
  return (
    obj(value) &&
    content(value) &&
    str(value.title) &&
    (value.workspaceName === undefined || str(value.workspaceName)) &&
    pos(value.rootPosition) &&
    (value.rootCollapsed === undefined || typeof value.rootCollapsed === "boolean") &&
    Array.isArray(value.branches) &&
    value.branches.length <= 100 &&
    value.branches.every(
      (b) =>
        obj(b) &&
        content(b) &&
        str(b.id) &&
        str(b.title) &&
        typeof b.color === "string" &&
        /^#[0-9a-fA-F]{6}$/.test(b.color) &&
        str(b.icon) &&
        ["left", "right"].includes(b.side as string) &&
        pos(b.position) &&
        typeof b.collapsed === "boolean" &&
        typeof b.archived === "boolean" &&
        (b.detached === undefined || typeof b.detached === "boolean") &&
        Array.isArray(b.tasks) &&
        b.tasks.length <= 100 &&
        b.tasks.every((t) => task(t)),
    ) &&
    Array.isArray(value.notes) &&
    value.notes.length <= 100 &&
    value.notes.every(
      (n) => obj(n) && str(n.id) && str(n.text) && pos(n.position),
    )
  );
}

/** Park a branch without changing its tasks, layout, or archive state. */
export function setBranchDetached(map: MindMap, id: string, detached: boolean) {
  const branch = map.branches.find((b) => b.id === id);
  if (branch && !branch.archived) branch.detached = detached;
}
export function attachedBranches(map: MindMap) {
  return map.branches.filter((b) => !b.archived && !b.detached);
}

export function findTask(tasks: Task[], id: string | undefined): Task | undefined {
  for (const task of tasks) {
    if (task.id === id) return task;
    const child = findTask(task.children ?? [], id);
    if (child) return child;
  }
}
function taskPath(tasks: Task[], id: string): Task[] | undefined {
  for (const task of tasks) {
    if (task.id === id) return [task];
    const path = taskPath(task.children ?? [], id);
    if (path) return [task, ...path];
  }
}

export function taskAddError(branch: Branch, parentId?: string): string | undefined {
  const path = parentId ? taskPath(branch.tasks, parentId) : [];
  if (!path) return "Parent task not found.";
  if (path.length >= 4) return "Tasks can be nested up to four levels.";
  const siblings = path.length ? path[path.length - 1].children ?? [] : branch.tasks;
  if (siblings.length >= 100) return "This task group already has 100 tasks.";
}

/** Add a task to a section or parent and reveal it in both views. */
export function appendTask(map: MindMap, branchId: string, task: Task, parentId?: string): boolean {
  const branch = map.branches.find((item) => item.id === branchId);
  if (!branch || taskAddError(branch, parentId)) return false;
  const path = parentId ? taskPath(branch.tasks, parentId)! : [];
  const parent = path[path.length - 1];
  if (parent) (parent.children ??= []).push(task);
  else branch.tasks.push(task);
  for (const ancestor of path) ancestor.collapsed = false;
  branch.collapsed = false;
  map.rootCollapsed = false;
  return true;
}
export function removeTask(tasks: Task[], id: string): Task[] {
  return tasks.filter((task) => task.id !== id).map((task) => ({
    ...task,
    ...(task.children ? { children: removeTask(task.children, id) } : {}),
  }));
}

export function isTaskComplete(task: Task): boolean {
  const stats = countTasks([task]);
  return stats.total > 0 && stats.done === stats.total;
}

export function taskStatus(task: Task): TaskStatus {
  if (isTaskComplete(task)) return "done";
  return task.status ?? (task.children?.length ? "in-progress" : "todo");
}

export function setTaskStatus(task: Task, status: TaskStatus) {
  task.done = status === "done";
  task.status = status === "done" ? "todo" : status;
  // A parent's completion is calculated from its leaves.
  if (task.children?.length) {
    for (const child of task.children) setTaskStatus(child, status);
  }
}
