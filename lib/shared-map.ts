import { attachedBranches, type MindMap, type Task } from "./model";
/** Share the active node tree and its descriptions, keeping internal notes private. */
export function sharedMap(map: MindMap): MindMap {
  const task = (item: Task): Task => ({
    id: item.id,
    title: item.title,
    createdAt: item.createdAt,
    done: item.done,
    status: item.status,
    collapsed: false,
    side: item.side,
    ...(item.position ? { position: item.position } : {}),
    description: item.description,
    attachments: item.attachments,
    ...(item.children ? { children: item.children.map(task) } : {}),
  });
  return {
    title: map.title,
    createdAt: map.createdAt,
    rootPosition: map.rootPosition,
    notes: [],
    description: map.description,
    attachments: map.attachments,
    branches: attachedBranches(map).map((branch) => ({
      id: branch.id,
      title: branch.title,
      createdAt: branch.createdAt,
      color: branch.color,
      icon: branch.icon,
      side: branch.side,
      position: branch.position,
      collapsed: false,
      archived: false,
      description: branch.description,
      attachments: branch.attachments,
      tasks: branch.tasks.map(task),
    })),
  };
}

/** A viewer may read only files actually exposed by that project's shared tree. */
export function sharedMapHasAttachment(map: MindMap, id: string): boolean {
  const view = sharedMap(map);
  const attached = (content: { attachments?: { id: string }[] }) =>
    !!content.attachments?.some((file) => file.id === id);
  const taskHasFile = (item: Task): boolean =>
    attached(item) || !!item.children?.some(taskHasFile);
  return (
    attached(view) ||
    view.branches.some(
      (branch) => attached(branch) || branch.tasks.some(taskHasFile),
    )
  );
}
