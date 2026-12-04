import { countTasks, percent, type MindMap, type Task } from "./model";
function publicTask(task: Task): {
  id: string;
  title: string;
  done: boolean;
  children?: ReturnType<typeof publicTask>[];
} {
  return {
    id: task.id,
    title: task.title,
    done: task.done,
    ...(task.children?.length
      ? { children: task.children.map(publicTask) }
      : {}),
  };
}
export function progressSnapshot(map: MindMap, updatedAt: string | null) {
  const branches = map.branches
    .filter((b) => !b.archived)
    .map((b) => ({
      id: b.id,
      title: b.title,
      color: b.color,
      detached: !!b.detached,
      tasks: b.tasks.map(publicTask),
      ...countTasks(b.tasks),
    }));
  const total = countTasks(
    map.branches
      .filter((b) => !b.archived && !b.detached)
      .flatMap((b) => b.tasks),
  );
  return {
    title: map.title,
    updatedAt,
    done: total.done,
    total: total.total,
    percent: percent(total.done, total.total),
    branches,
  };
}
export type ProgressSnapshot = ReturnType<typeof progressSnapshot>;
