"use client";

import { AddedTime } from "@/components/added-time";

import { useState, type CSSProperties, type DragEvent } from "react";
import { Check, ChevronRight, GripVertical, List, Plus, Trash2 } from "lucide-react";
import { taskStatus, taskStatuses, setTaskStatus, type TaskStatus, countTasks, findTask, percent, removeTask, taskAddError, type Branch, type MindMap, type Task } from "@/lib/model";
import { adjacentListItem, moveListItem, type ListItem, type ListPlacement } from "@/lib/list-order";
import { useMap } from "@/lib/store";

export function TaskList({ map, search, open, addTask, addBranch }: {
  map: MindMap;
  search: string;
  open: (branch: string, task?: string) => void;
  addTask: (branch: string, parent?: string) => void;
  addBranch: () => void;
}) {
  const change = useMap((state) => state.change);
  const [dragging, setDragging] = useState<ListItem | null>(null);
  const [drop, setDrop] = useState<{ key: string; placement: ListPlacement } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const draggingSection = dragging !== null && !dragging.task;
  const keyOf = (item: ListItem) => JSON.stringify([item.branch, item.task]);
  function move(source: ListItem, target: ListItem, placement: ListPlacement) {
    const draft = structuredClone(map);
    if (!moveListItem(draft, source, target, placement)) {
      setAnnouncement("This move is not available. Choose a different position.");
      return;
    }
    change((current) => { moveListItem(current, source, target, placement); });
    setAnnouncement("Moved. Changes save automatically. Use undo to restore the previous order.");
  }
  function deleteItem(item: ListItem, title: string) {
    change((draft) => {
      if (item.task) {
        const branch = draft.branches.find((branch) => branch.id === item.branch);
        if (branch) branch.tasks = removeTask(branch.tasks, item.task);
      } else {
        draft.branches = draft.branches.filter((branch) => branch.id !== item.branch);
      }
    });
    setAnnouncement(`Deleted ${title} and its contents. Use undo to restore it.`);
  }
  function deleteButton(item: ListItem, title: string) {
    return <button className="icon-button issue-delete" aria-label={`Delete ${item.task ? "task" : "branch"} ${title} and its contents`} title={`Delete ${item.task ? "task" : "branch"}`} onClick={() => deleteItem(item, title)}><Trash2 size={14} /></button>;
  }
  function controls(item: ListItem, title: string) {
    return <span className="issue-move-controls">
      <button className="issue-grip" draggable aria-label={`Drag ${title} to move. Use Alt and arrow keys to reorder.`}
        onDragStart={(event) => {
          event.stopPropagation();
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", title);
          setDragging(item);
        }}
        onDragEnd={() => { setDragging(null); setDrop(null); }}
        onKeyDown={(event) => {
          if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
          event.preventDefault();
          const direction = event.key === "ArrowUp" ? -1 : 1;
          const neighbor = adjacentListItem(map, item, direction);
          if (neighbor) move(item, neighbor, direction === -1 ? "before" : "after");
        }}><GripVertical size={14} /></button>

    </span>;
  }
  function dropHandlers(target: ListItem) {
    function placement(event: DragEvent<HTMLElement>): ListPlacement {
      if (!target.task && dragging?.task) return "inside";
      const bounds = event.currentTarget.getBoundingClientRect();
      const fraction = (event.clientY - bounds.top) / bounds.height;
      if (target.task && fraction > .3 && fraction < .7) return "inside";
      return fraction < .5 ? "before" : "after";
    }
    return {
      onDragOver: (event: DragEvent<HTMLElement>) => {
        if (!dragging) return;
        event.preventDefault(); event.stopPropagation();
        const position = placement(event);
        const draft = structuredClone(map);
        const allowed = moveListItem(draft, dragging, target, position);
        event.dataTransfer.dropEffect = allowed ? "move" : "none";
        setDrop(allowed ? { key: keyOf(target), placement: position } : null);
      },
      onDrop: (event: DragEvent<HTMLElement>) => {
        if (!dragging) return;
        event.preventDefault(); event.stopPropagation();
        move(dragging, target, placement(event));
        setDragging(null); setDrop(null);
      },
      onDragLeave: (event: DragEvent<HTMLElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDrop(null);
      },
    };
  }
  function dropClass(item: ListItem) {
    return drop?.key === keyOf(item) ? ` issue-drop-${drop.placement}` : "";
  }
  const query = search.trim().toLowerCase();
  const matches = (task: Task): boolean => task.title.toLowerCase().includes(query) || !!task.tags?.some((tag) => tag.toLowerCase().includes(query)) || !!task.children?.some(matches);
  const branches = map.branches.filter((branch) => !branch.archived && !branch.detached);
  const visible = branches.filter((branch) => !query || branch.title.toLowerCase().includes(query) || branch.tasks.some(matches));
  const stats = countTasks(branches.flatMap((branch) => branch.tasks));
  function toggle(branchId: string, taskId?: string) {
    change((draft) => {
      const branch = draft.branches.find((item) => item.id === branchId);
      const target = taskId && branch ? findTask(branch.tasks, taskId) : branch;
      if (target) target.collapsed = !target.collapsed;
    });
  }
  function rows(tasks: Task[], branch: Branch, depth = 0, showAll = false): React.ReactNode {
    return tasks.filter((task) => !query || showAll || matches(task)).map((task) => {
      const nested = !!task.children?.length;
      const progress = countTasks([task]);
      const done = progress.total > 0 && progress.done === progress.total;
      const addError = taskAddError(branch, task.id);
      return <li key={task.id}>
        <div className={`issue-row ${done ? "issue-done" : ""}${dropClass({ branch: branch.id, task: task.id })}`} style={{ "--issue-depth": depth } as CSSProperties} {...dropHandlers({ branch: branch.id, task: task.id })}>
          {controls({ branch: branch.id, task: task.id }, task.title)}
          {nested ? <button className="issue-expand" aria-label={`${task.collapsed ? "Expand" : "Collapse"} ${task.title}`} aria-expanded={!!query || !task.collapsed} onClick={() => toggle(branch.id, task.id)}><ChevronRight size={14} style={{ transform: query || !task.collapsed ? "rotate(90deg)" : undefined }} /></button> : <span className="issue-expand" />}
          <button className={`issue-status ${done ? "complete" : ""}`} disabled={nested} aria-label={nested ? `${progress.done} of ${progress.total} steps completed` : `${done ? "Uncheck" : "Complete"} ${task.title}`} onClick={() => change((draft) => {
            const target = findTask(draft.branches.find((item) => item.id === branch.id)!.tasks, task.id);
            if (target) setTaskStatus(target, target.done ? "todo" : "done");
          })}>{done && <Check size={11} strokeWidth={3} />}</button>
          <button className="issue-title" onClick={() => open(branch.id, task.id)}>{task.title}</button>
          {!!task.tags?.length && <span className="issue-tags">{task.tags.map((tag) => <span className="issue-tag" key={tag}>{tag}</span>)}</span>}
          <AddedTime createdAt={task.createdAt} />
          {nested && <span className="issue-count">{progress.done}/{progress.total}</span>}
          <select className={`issue-state issue-status-select ${done ? "complete" : ""}`} aria-label={`Status of ${task.title}`} value={taskStatus(task)} onChange={(event) => {
            const status = event.target.value as TaskStatus;
            change((draft) => {
              const target = findTask(draft.branches.find((item) => item.id === branch.id)?.tasks ?? [], task.id);
              if (target) setTaskStatus(target, status);
            });
          }}>{Object.entries(taskStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
          <button type="button" className="icon-button issue-add-child" disabled={!!addError} title={addError || "Add subtask"} aria-label={`Add subtask to ${task.title}`} onClick={() => addTask(branch.id, task.id)}><Plus size={15} /></button>
          {deleteButton({ branch: branch.id, task: task.id }, task.title)}
        </div>
        {nested && (query || !task.collapsed) && <ul>{rows(task.children!, branch, depth + 1, showAll || task.title.toLowerCase().includes(query))}</ul>}
      </li>;
    });
  }
  return <section className="task-list-view editable-task-list" aria-label="Task list">
    <header className="task-list-header">
      <div><div className="task-list-eyebrow"><List size={14} /> List view</div><h1>{map.title}</h1><p>{stats.done} of {stats.total} tasks complete <span>·</span> {percent(stats.done, stats.total)}%</p></div>
      <button className="primary-button" onClick={addBranch}><Plus size={15} /> New branch</button>
    </header>
    <p className="issue-move-hint">Drag the handles to reorder. Drop in the middle of a task to nest it, or on a section to move it there.</p>
    <p className="issue-sr-only" role="status">{announcement}</p>
    <div className="issue-columns"><span>Task</span><span>Status</span></div>
    {visible.map((branch) => {
      const progress = countTasks(branch.tasks);
      const expanded = !draggingSection && (!!query || !branch.collapsed);
      return <section className="issue-group" key={branch.id} aria-label={branch.title}>
        <div className={`issue-group-header${dropClass({ branch: branch.id })}`} {...dropHandlers({ branch: branch.id })}>
          {controls({ branch: branch.id }, branch.title)}
          <button className="issue-expand" onClick={() => toggle(branch.id)} aria-expanded={expanded} aria-label={`${expanded ? "Collapse" : "Expand"} ${branch.title}`}><ChevronRight size={14} style={{ transform: expanded ? "rotate(90deg)" : undefined }} /></button>
          <span className="issue-branch-dot" style={{ background: branch.color }} />
          <button className="issue-group-title" onClick={() => open(branch.id)}>{branch.title}</button>
          <AddedTime createdAt={branch.createdAt} />
          <span className="issue-count">{progress.done}/{progress.total}</span>
          <button className="icon-button" onClick={() => addTask(branch.id)} aria-label={`Add task to ${branch.title}`}><Plus size={15} /></button>
          {deleteButton({ branch: branch.id }, branch.title)}
        </div>
        {expanded && <><ul>{rows(branch.tasks, branch, 0, !!query && branch.title.toLowerCase().includes(query))}</ul>{!branch.tasks.length && <button className="issue-add" onClick={() => addTask(branch.id)}><Plus size={14} /> Add a task</button>}</>}
      </section>;
    })}
    {!visible.length && <div className="issue-empty"><List size={25} /><h2>{query ? "No matching tasks" : "A fresh start"}</h2><p>{query ? "Try a different search." : "Add a branch to start organizing your tasks."}</p>{!query && <button className="primary-button" onClick={addBranch}><Plus size={15} /> Add branch</button>}</div>}
  </section>;
}
