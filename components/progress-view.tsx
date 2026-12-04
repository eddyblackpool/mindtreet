"use client";
import { SignOut } from "./sign-out";
import { useCallback, useEffect, useState } from "react";
import {
  Sprout,
  Eye,
  RefreshCw,
  Check,
  Clock3,
  ChevronDown,
  Search,
  Archive,
  CheckCheck,
} from "lucide-react";
import { countTasks, percent, type Task } from "@/lib/model";
import type { ProgressSnapshot } from "@/lib/progress";
function TaskProgress({ task }: { task: Task }) {
  const stats = countTasks([task]),
    done = stats.total > 0 && stats.done === stats.total;
  const label = (
    <>
      <span className={`progress-task-icon ${done ? "done" : ""}`}>
        {done ? <Check size={15} strokeWidth={3} /> : <span />}
      </span>
      <span className="progress-task-name">{task.title}</span>
      {task.children?.length ? (
        <span className="progress-task-count">
          {stats.done}/{stats.total}
          <ChevronDown size={14} />
        </span>
      ) : (
        <span className="progress-task-state">{done ? "Done" : "To do"}</span>
      )}
    </>
  );
  return task.children?.length ? (
    <details className={`progress-task ${done ? "complete" : ""}`}>
      <summary>{label}</summary>
      <div className="progress-subtasks">
        {task.children.map((child) => (
          <TaskProgress key={child.id} task={child} />
        ))}
      </div>
    </details>
  ) : (
    <div className={`progress-task leaf-task ${done ? "complete" : ""}`}>
      {label}
    </div>
  );
}
function matches(task: Task, query: string): boolean {
  return (
    task.title.toLowerCase().includes(query) ||
    !!task.children?.some((t) => matches(t, query))
  );
}
export default function ProgressView({
  project = "default",
  showMap = false,
}: {
  project?: string;
  showMap?: boolean;
}) {
  const [data, setData] = useState<ProgressSnapshot | null>(null),
    [error, setError] = useState(""),
    [refreshing, setRefreshing] = useState(false),
    [search, setSearch] = useState("");
  const refresh = useCallback(async (signal?: AbortSignal) => {
    setRefreshing(true);
    try {
      const project = new URLSearchParams(window.location.search).get(
        "project",
      );
      const response = await fetch(
        project
          ? `/api/progress?project=${encodeURIComponent(project)}`
          : "/api/progress",
        {
          cache: "no-store",
          signal,
        },
      );
      if (!response.ok)
        throw Error(
          response.status === 401
            ? "Your view session has expired. Open your project link again."
            : "Could not refresh progress. Your last view is shown below.",
        );
      setData(await response.json());
      setError("");
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError((e as Error).message);
    } finally {
      setRefreshing(false);
    }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    const tick = () => {
      if (document.visibilityState === "visible")
        void refresh(controller.signal);
    };
    const interval = setInterval(tick, 30000);
    window.addEventListener("focus", tick);
    return () => {
      controller.abort();
      clearInterval(interval);
      window.removeEventListener("focus", tick);
    };
  }, [refresh]);
  const q = search.trim().toLowerCase();
  const active = data?.branches.filter((b) => !b.detached) ?? [];
  const parked = data?.branches.filter((b) => b.detached) ?? [];
  const visible = (branches: ProgressSnapshot["branches"]) =>
    branches.filter(
      (b) =>
        !q ||
        b.title.toLowerCase().includes(q) ||
        b.tasks.some((t) => matches(t, q)),
    );
  const cards = (branches: ProgressSnapshot["branches"]) =>
    visible(branches).map((b) => (
      <section className="progress-branch" key={b.id}>
        <div className="progress-branch-header">
          <span
            className="progress-branch-marker"
            style={{ background: b.color }}
          />
          <h3>{b.title}</h3>
          <span>
            {b.done}/{b.total}
          </span>
        </div>
        <div className="progress-branch-bar">
          <span
            style={{
              width: `${percent(b.done, b.total)}%`,
              background: b.color,
            }}
          />
        </div>
        <div className="progress-branch-tasks">
          {b.tasks
            .filter(
              (t) => !q || b.title.toLowerCase().includes(q) || matches(t, q),
            )
            .map((t) => (
              <TaskProgress task={t} key={t.id} />
            ))}
        </div>
      </section>
    ));
  return (
    <div className="progress-page">
      <header className="progress-header">
        <div className="progress-brand">
          <Sprout size={27} />
          <strong>
            Mind Tree<span>.</span>
          </strong>
        </div>
        <span className="progress-header-divider" />
        <span className="progress-project-title">
          {data?.title ?? "Project progress"}
        </span>
        {showMap && (
          <a
            className="progress-map-link"
            href={`/view?project=${encodeURIComponent(project)}`}
          >
            View mind map
          </a>
        )}
        <span className="view-only-badge">
          <Eye size={15} />
          View only
        </span>
        {!showMap && <SignOut />}
      </header>
      <main className="progress-main">
        <div className="progress-page-heading">
          <div>
            <p className="progress-eyebrow">PROJECT PROGRESS</p>
            <h1>{data?.title ?? "Loading your project…"}</h1>
            <p className="progress-intro">
              What’s complete, what’s next, and what’s planned for later.
            </p>
          </div>
          <button
            className="progress-refresh"
            disabled={refreshing}
            onClick={() => void refresh()}
          >
            <RefreshCw size={16} className={refreshing ? "spin" : ""} />
            Refresh
          </button>
        </div>
        {error && (
          <div className="progress-error" role="alert">
            {error}
          </div>
        )}
        {data && (
          <>
            <section className="progress-overview">
              <div className="progress-overall">
                <div className="progress-overall-label">
                  <span>Overall progress</span>
                  <strong>
                    {data.percent}
                    <small>%</small>
                  </strong>
                </div>
                <div className="progress-overall-track">
                  <span style={{ width: `${data.percent}%` }} />
                </div>
                <p>
                  {data.done} of {data.total} active tasks completed
                </p>
              </div>
              <div className="progress-stat">
                <CheckCheck size={21} />
                <strong>{data.done}</strong>
                <span>Completed</span>
              </div>
              <div className="progress-stat">
                <Clock3 size={21} />
                <strong>{data.total - data.done}</strong>
                <span>Remaining</span>
              </div>
              <div className="progress-stat">
                <Archive size={21} />
                <strong>{parked.length}</strong>
                <span>Parked sections</span>
              </div>
            </section>
            <div className="progress-update">
              <span className="live-dot" />
              <span>
                {data.updatedAt
                  ? `Last saved ${new Date(data.updatedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}`
                  : "Initial project plan · awaiting the first saved update"}
              </span>
              <span>Refreshes every 30 seconds</span>
            </div>
            <div className="progress-section-heading">
              <h2>
                Active work <span>{active.length}</span>
              </h2>
              <label className="progress-search">
                <Search size={16} />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Find a feature…"
                  aria-label="Find a feature"
                />
              </label>
            </div>
            <div className="progress-branch-grid">{cards(active)}</div>
            {parked.length > 0 && (
              <>
                <div className="progress-section-heading parked-section-heading">
                  <div>
                    <h2>
                      Parked & future scope <span>{parked.length}</span>
                    </h2>
                    <p>Kept in the plan, outside the active progress total.</p>
                  </div>
                </div>
                <div className="progress-branch-grid parked-progress">
                  {cards(parked)}
                </div>
              </>
            )}
            {q && !visible(data.branches).length && (
              <div className="progress-no-results">
                No matching features. Try another search.
              </div>
            )}
            <footer className="progress-footer">
              <Eye size={15} />
              <span>
                This is a read-only view. Updates appear here after the project
                owner saves them.
              </span>
            </footer>
          </>
        )}
      </main>
    </div>
  );
}
