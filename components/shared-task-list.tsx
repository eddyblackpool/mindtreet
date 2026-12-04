"use client";

import { AddedTime } from "@/components/added-time";

import { useState } from "react";
import { Check, ChevronRight, List } from "lucide-react";
import { attachedBranches, countTasks, percent, taskStatus, taskStatuses, type MindMap, type NodeContent, type Task } from "@/lib/model";

type SharedNode = NodeContent & { title: string; children?: Task[] };

export function SharedTaskList({ map, open }: { map: MindMap; open: (node: SharedNode) => void }) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const branches = attachedBranches(map);
  const stats = countTasks(branches.flatMap((branch) => branch.tasks));
  function toggle(key: string) {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  }
  function expand(key: string, title: string) {
    return <button className="issue-expand" aria-label={`${collapsed.has(key) ? "Expand" : "Collapse"} ${title}`} aria-expanded={!collapsed.has(key)} onClick={() => toggle(key)}><ChevronRight size={14} style={{ transform: collapsed.has(key) ? undefined : "rotate(90deg)" }} /></button>;
  }
  function rows(tasks: Task[], branch: string, depth = 0): React.ReactNode {
    return tasks.map((task) => {
      const nested = !!task.children?.length;
      const progress = countTasks([task]);
      const done = progress.total > 0 && progress.done === progress.total;
      const key = JSON.stringify([branch, task.id]);
      return <li key={task.id}>
        <div className={`issue-row ${done ? "issue-done" : ""}`} style={{ paddingLeft: 24 + depth * 24 }}>
          {nested ? expand(key, task.title) : <span className="issue-expand" />}
          <span className={`issue-status ${done ? "complete" : ""}`} role="img" aria-label={taskStatuses[taskStatus(task)]}>{done && <Check size={11} />}</span>
          <button className="issue-title" onClick={() => open(task)}>{task.title}</button>
          <AddedTime createdAt={task.createdAt} />
          {nested && <span className="issue-count">{progress.done}/{progress.total}</span>}
          <span className={`issue-state ${done ? "complete" : ""}`}>{taskStatuses[taskStatus(task)]}</span>
        </div>
        {nested && !collapsed.has(key) && <ul>{rows(task.children!, branch, depth + 1)}</ul>}
      </li>;
    });
  }
  return <section className="task-list-view shared-task-list" aria-label="Shared task list">
    <header className="task-list-header"><div>
      <div className="task-list-eyebrow"><List size={14} /> List view</div>
      <h1>{map.title}</h1>
      <p>{stats.done} of {stats.total} tasks complete <span>·</span> {percent(stats.done, stats.total)}%</p>
    </div></header>
    <div className="issue-columns"><span>Task</span><span>Status</span></div>
    {branches.map((branch) => {
      const progress = countTasks(branch.tasks);
      const key = JSON.stringify([branch.id]);
      return <section className="issue-group" key={branch.id} aria-label={branch.title}>
        <div className="issue-group-header">
          {expand(key, branch.title)}
          <span className="issue-branch-dot" style={{ background: branch.color }} />
          <button className="issue-group-title" onClick={() => open(branch)}>{branch.title}</button>
          <AddedTime createdAt={branch.createdAt} />
          <span className="issue-count">{progress.done}/{progress.total}</span>
        </div>
        {!collapsed.has(key) && <><ul>{rows(branch.tasks, branch.id)}</ul>{!branch.tasks.length && <p className="shared-list-empty">No tasks in this section yet.</p>}</>}
      </section>;
    })}
    {!branches.length && <div className="issue-empty"><List size={25} /><h2>No tasks to show yet</h2><p>Shared tasks will appear here.</p></div>}
  </section>;
}
