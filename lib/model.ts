export type Task = {
  id: string;
  title: string;
  done: boolean;
  children?: Task[];
  position?: { x: number; y: number };
};
export type Branch = {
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
export type MindMap = {
  title: string;
  workspaceName?: string;
  branches: Branch[];
  notes: Note[];
  rootPosition: { x: number; y: number };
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
  const task = (v: unknown, depth = 0): boolean =>
    obj(v) &&
    str(v.id) &&
    str(v.title) &&
    typeof v.done === "boolean" &&
    (v.position === undefined || pos(v.position)) &&
    (v.children === undefined ||
      (depth < 3 &&
        Array.isArray(v.children) &&
        v.children.length <= 100 &&
        v.children.every((t) => task(t, depth + 1))));
  return (
    obj(value) &&
    str(value.title) &&
    (value.workspaceName === undefined || str(value.workspaceName)) &&
    pos(value.rootPosition) &&
    Array.isArray(value.branches) &&
    value.branches.length <= 100 &&
    value.branches.every(
      (b) =>
        obj(b) &&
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
