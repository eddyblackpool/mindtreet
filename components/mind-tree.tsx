"use client";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  PanOnScrollMode,
  Background,
  BackgroundVariant,
  useReactFlow,
  useKeyPress,
  type NodeProps,
  type Node,
  type OnNodesChange,
  applyNodeChanges,
  type Viewport,
} from "@xyflow/react";
import {
  Sprout,
  Network,
  List,
  Box,
  Inbox,
  Tag,
  Archive,
  Settings,
  ChevronDown,
  Search,
  Bell,
  Undo2,
  Redo2,
  Minus,
  Plus,
  Maximize,
  MousePointer2,
  Hand,
  StickyNote,
  MoreHorizontal,
  Cloud,
  Loader2,
  Check,
  Laptop,
  BookOpen,
  Heart,
  UserRound,
  Database,
  Rocket,
  Leaf,
  X,
  Trash2,
  Download,
  Upload,
  Keyboard,
  CircleHelp,
  RotateCcw,
  ArrowUpRight,
  ChevronRight,
  Pencil,
  Unplug,
  Link2,
  Eye,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useMap } from "@/lib/store";
import {
  attachNode,
  findAttachTarget,
  treeNodeRef,
} from "@/lib/node-attachment";
import { TreeHandles } from "@/components/tree-handles";
import { ShareProject } from "@/components/share-project";
import { TaskList } from "@/components/task-list";
import { Projects } from "@/components/projects";
import { HeaderMenu } from "@/components/header-menu";
import { NodeDetails } from "@/components/node-details";
import {
  type Branch,
  type Task,
  type TaskStatus,
  taskStatuses,
  taskStatus,
  setTaskStatus,
  type MindMap,
  countTasks,
  findTask,
  removeTask,
  percent,
  uid,
  validMap,
  attachedBranches,
  appendTask,
  taskAddError,
  setBranchDetached,
} from "@/lib/model";
import {
  alignMapNodes,
  categoryOffset,
  createAlignedMapLayout,
  routeMapEdges,
  settleNodeDrop,
} from "@/lib/map-layout";
import { loadMap, createMapSaver, type StorageMode } from "@/lib/map-persistence";
import "@xyflow/react/dist/style.css";
const icons: Record<string, LucideIcon> = {
  laptop: Laptop,
  book: BookOpen,
  heart: Heart,
  user: UserRound,
  database: Database,
  rocket: Rocket,
  leaf: Leaf,
};
const colors = [
  "#9b68ee",
  "#58b952",
  "#ed76a6",
  "#f3b525",
  "#5b9ff0",
  "#40b5aa",
];
type Dialog =
  | { type: "details"; branch?: string; task?: string }
  | { type: "branch"; id?: string }
  | { type: "task"; branch: string; task?: string; parent?: string }
  | { type: "settings" }
  | { type: "help" }
  | { type: "notifications" }
  | null;
type UIData = {
  branch?: Branch;
  task?: Task;
  map?: MindMap;
  text?: string;
  search: string;
  direction?: "left" | "right";
  editing: string | null;
  add: (branch?: string, task?: string) => void;
  finishEditing: () => void;
};
type MapNode = Node<UIData>;
function Progress({ done, total }: { done: number; total: number }) {
  return (
    <div className="progress-track">
      <span style={{ width: `${percent(done, total)}%` }} />
    </div>
  );
}
function InlineTitle({
  data,
  title,
  task,
}: {
  data: UIData;
  title: string;
  task?: string;
}) {
  const [value, setValue] = useState(title);
  const input = useRef<HTMLInputElement>(null);
  const finished = useRef(false);
  const change = useMap((s) => s.change);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  const finish = (cancel = false) => {
    if (finished.current) return;
    finished.current = true;
    if (!cancel && value.trim() && value.trim() !== title) {
      change((m) => {
        if (!data.branch) {
          m.title = value.trim();
          return;
        }
        const branch = m.branches.find((b) => b.id === data.branch!.id);
        const target = task && branch ? findTask(branch.tasks, task) : branch;
        if (target) target.title = value.trim();
      });
    }
    data.finishEditing();
  };
  return (
    <input
      ref={input}
      className="inline-node-title nodrag nopan nowheel"
      aria-label={task ? "Task title" : data.branch ? "Branch title" : "Map title"}
      maxLength={data.branch && !task ? 80 : 160}
      value={value}
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => finish()}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Enter" || event.key === "Escape") {
          event.preventDefault();
          finish(event.key === "Escape");
        }
      }}
    />
  );
}
function BranchNode({ data, selected }: NodeProps<MapNode>) {
  const b = data.branch!;
  const change = useMap((s) => s.change);
  const stats = countTasks(b.tasks);
  const Icon = icons[b.icon] || Leaf;
  return (
    <div
      className={`category ${selected ? "node-selected" : ""}`}
      style={{ "--branch-color": b.color } as CSSProperties}
    >
      <TreeHandles color={b.color} />
      <button
        className={`node-plus nodrag nopan ${data.direction ?? b.side}`}
        title="Add task"
        aria-label={`Add task to ${b.title}`}
        onClick={() => data.add(b.id)}
      >
        <Plus size={16} />
      </button>
      <Icon className="category-icon" size={29} strokeWidth={1.8} />
      <div className="category-info">
        {data.editing === b.id ? (
          <InlineTitle data={data} title={b.title} />
        ) : (
          <strong title={b.title}>{b.title}</strong>
        )}
        <span>
          {percent(stats.done, stats.total)}% <i>·</i> {stats.done}/
          {stats.total}
        </span>
        <Progress {...stats} />
      </div>
      <button
        className="icon-button collapse nodrag"
        title={b.collapsed ? "Expand branch" : "Collapse branch"}
        aria-label={`${b.collapsed ? "Expand" : "Collapse"} ${b.title}`}
        aria-expanded={!b.collapsed}
        onClick={() =>
          change((m) => {
            const branch = m.branches.find((v) => v.id === b.id)!;
            branch.collapsed = !branch.collapsed;
          })
        }
      >
        <ChevronDown
          size={18}
          style={{ transform: b.collapsed ? "rotate(-90deg)" : undefined }}
        />
      </button>
    </div>
  );
}
function TaskNode({ data, selected }: NodeProps<MapNode>) {
  const b = data.branch!,
    task = data.task!;
  const change = useMap((s) => s.change);
  const nested = !!task.children?.length,
    stats = countTasks([task]);
  const done = stats.done === stats.total;
  const addError = taskAddError(b, task.id);
  const match =
    data.search && task.title.toLowerCase().includes(data.search.toLowerCase());
  return (
    <div
      className={`task-row ${done ? "is-done" : ""} ${match ? "search-match" : ""} ${selected ? "task-selected" : ""}`}
    >
      <TreeHandles color={b.color} />
      {nested && (
        <button
          className="icon-button nodrag nopan"
          aria-label={`${task.collapsed ? "Expand" : "Collapse"} ${task.title}`}
          aria-expanded={!task.collapsed}
          onClick={(event) => {
            event.stopPropagation();
            change((map) => {
              const branch = map.branches.find((item) => item.id === b.id);
              const target = branch && findTask(branch.tasks, task.id);
              if (target) target.collapsed = !target.collapsed;
            });
          }}
        >
          <ChevronRight size={14} style={{ transform: task.collapsed ? undefined : "rotate(90deg)" }} />
        </button>
      )}
      <button
        className={`nodrag task-check ${done ? "checked" : ""}`}
        aria-label={`${done ? "Uncheck" : "Complete"} ${task.title}${nested ? " and its subtasks" : ""}`}
        onClick={(event) => {
          event.stopPropagation();
          change((m) => {
            const t = findTask(m.branches.find((v) => v.id === b.id)!.tasks, task.id)!;
            const complete = (item: Task) => {
              item.done = !done;
              item.children?.forEach(complete);
            };
            complete(t);
          });
        }}
      >
        {done && <Check size={13} strokeWidth={3} />}
      </button>
      {data.editing === task.id ? (
        <InlineTitle data={data} title={task.title} task={task.id} />
      ) : (
        <button
          className="task-title"
          title={task.title}
        >
          {task.title}
        </button>
      )}
      <button
        className={`node-plus nodrag nopan ${data.direction ?? b.side}`}
        title={addError || "Add subtask"}
        aria-label={`Add subtask to ${task.title}`}
        disabled={!!addError}
        onClick={() => data.add(b.id, task.id)}
      >
        <Plus size={16} />
      </button>
      {nested && (
        <span className={done ? "count-done" : "task-count"}>
          {stats.done}/{stats.total}
        </span>
      )}
      <button
        type="button"
        className="task-remove nodrag nopan"
        title={nested ? "Remove task and its steps" : "Remove task"}
        aria-label={`Remove ${task.title}${nested ? " and its steps" : ""}`}
        onClick={(event) => {
          event.stopPropagation();
          change((m) => {
            const branch = m.branches.find((branch) => branch.id === b.id);
            if (branch) branch.tasks = removeTask(branch.tasks, task.id);
          });
        }}
      >
        <Trash2 size={14} />
      </button>
    </div>
  );
}
function RootNode({ data }: NodeProps<MapNode>) {
  const m = data.map!;
  const change = useMap((s) => s.change);
  const stats = countTasks(attachedBranches(m).flatMap((b) => b.tasks));
  return (
    <div className="root-node">
      <TreeHandles color="#a480e9" />
      <button
        className="node-plus nodrag nopan right"
        title="Add branch"
        aria-label="Add branch"
        onClick={() => data.add()}
      >
        <Plus size={16} />
      </button>
      <Leaf size={42} className="root-leaf" strokeWidth={1.6} />
      <div className="root-info">
        {data.editing === "root" ? (
          <InlineTitle data={data} title={m.title} />
        ) : (
          <h1 title={m.title}>{m.title}</h1>
        )}
        <p>
          {percent(stats.done, stats.total)}% <span>·</span> {stats.done}/
          {stats.total}
        </p>
        <Progress {...stats} />
      </div>
      <button
        className="icon-button root-collapse nodrag nopan"
        aria-label={`${m.rootCollapsed ? "Expand" : "Collapse"} ${m.title}`}
        title={m.rootCollapsed ? "Expand map" : "Collapse map"}
        aria-expanded={!m.rootCollapsed}
        onClick={(event) => {
          event.stopPropagation();
          change((map) => {
            map.rootCollapsed = !map.rootCollapsed;
          });
        }}
      >
        <ChevronDown
          size={18}
          style={{ transform: m.rootCollapsed ? "rotate(-90deg)" : undefined }}
        />
      </button>
    </div>
  );
}
function NoteNode({ id, data }: NodeProps<MapNode>) {
  const change = useMap((s) => s.change);
  return (
    <div className="note-node">
      <StickyNote size={16} />
      <textarea
        maxLength={2000}
        className="nodrag nowheel"
        aria-label="Note text"
        placeholder="A little thought…"
        value={data.text}
        onChange={(e) =>
          change((m) => {
            m.notes.find((n) => n.id === id)!.text = e.target.value;
          })
        }
      />
      <button
        className="icon-button nodrag"
        title="Delete note"
        onClick={() =>
          change((m) => {
            m.notes = m.notes.filter((n) => n.id !== id);
          })
        }
      >
        <X size={15} />
      </button>
    </div>
  );
}
const nodeTypes = {
  branch: BranchNode,
  task: TaskNode,
  root: RootNode,
  note: NoteNode,
};
type ProjectView = "Mind Map" | "List";

function MindTreeApp({ initialView }: { initialView: ProjectView }) {
  const { map, setInitial, change, undo, redo, past, future } = useMap();
  const [sharing, setSharing] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const editTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(editTimer.current), []);
  const finishEditing = useCallback(() => setEditing(null), []);
  const add = useCallback(
    (branchId?: string, taskId?: string) => {
      const id = uid();
      change((m) => {
        m.rootCollapsed = false;
        if (branchId) {
          const branch = m.branches.find((b) => b.id === branchId);
          if (!branch) return;
          const task: Task = { id, title: "New task", done: false, createdAt: new Date().toISOString() };
          appendTask(m, branchId, task, taskId);
        } else {
          const siblings = attachedBranches(m).filter(
            (b) => b.side === "right",
          );
          const branch: Branch = {
            id,
            title: "New branch",
            color: colors[m.branches.length % colors.length],
            icon: "leaf",
            side: "right",
            collapsed: false,
            archived: false,
            position: { x: m.rootPosition.x + 340, y: 0 },
            tasks: [],
          };
          branch.position.y = siblings.length
            ? Math.max(
                ...siblings.map((b) => b.position.y + categoryOffset(b).y),
              ) +
              130 -
              categoryOffset(branch).y
            : m.rootPosition.y + 19 - categoryOffset(branch).y;
          m.branches.push(branch);
        }
      });
      setEditing(id);
    },
    [change],
  );
  const [view, setView] = useState<string>(initialView);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"saved" | "saving" | "error">("saved");
  const [loadError, setLoadError] = useState("");
  const [storageMode, setStorageMode] = useState<StorageMode>("file");
  const [tool, setTool] = useState("select");
  const spacePressed = useKeyPress("Space", {
    actInsideInputWithModifier: false,
  });
  const panning = !dialog && !sharing && (spacePressed || tool === "hand");
  const [menu, setMenu] = useState(false);
  const [zoom, setZoom] = useState(1);
  const viewport = useRef<Viewport | undefined>(undefined);
  const attachTarget = useRef<string | null>(null);
  const dragOrigins = useRef(new Map<string, { x: number; y: number }>());
  const [nodes, setNodes] = useState<MapNode[]>([]);
  const [toast, setToast] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const initial = useRef(true);
  const projectId = useRef("default");
  const saver = useRef<ReturnType<typeof createMapSaver> | null>(null);
  const latestMap = useRef(map);
  latestMap.current = map;
  const flow = useReactFlow<MapNode>();
  useEffect(() => {
    const flush = () => {
      const current = latestMap.current;
      if (current && saver.current)
        void saver.current(current, true).then(() => {
          if (latestMap.current === current) setStatus("saved");
        }).catch(() => setStatus("error"));
    };
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, []);
  const notify = (s: string) => {
    setToast(s);
    setTimeout(() => setToast(""), 3200);
  };
  useEffect(() => {
    projectId.current =
      new URLSearchParams(window.location.search).get("project") || "default";
    try {
      const saved = JSON.parse(
        localStorage.getItem(`mind-tree-viewport:${projectId.current}`) ||
          "null",
      );
      if (
        saved &&
        Number.isFinite(saved.x) &&
        Number.isFinite(saved.y) &&
        Number.isFinite(saved.zoom) &&
        saved.zoom >= 0.25 &&
        saved.zoom <= 1.6
      ) {
        viewport.current = { x: saved.x, y: saved.y, zoom: saved.zoom };
        setZoom(saved.zoom);
      }
    } catch {
      // An unavailable browser store or invalid preference should not block loading.
    }
    loadMap({ projectId: projectId.current })
      .then(({ map, mode, revision }) => {
        saver.current = createMapSaver(map, revision, mode, { projectId: projectId.current });
        initial.current = true;
        setStorageMode(mode);
        setInitial(map);
      })
      .catch((e) => setLoadError(e.message));
  }, [setInitial]);
  useEffect(() => {
    if (!map || !saver.current) return;
    if (initial.current) {
      initial.current = false;
      return;
    }
    setStatus("saving");
    const timer = setTimeout(async () => {
      if (latestMap.current !== map || !saver.current) return;
      try {
        await saver.current(map);
        if (latestMap.current === map) setStatus("saved");
      } catch (e) {
        setStatus("error");
        notify((e as Error).message);
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [map, storageMode]);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).matches(
        "input,textarea,[contenteditable]",
      );
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key === "Escape") {
        setDialog(null);
        setSearch("");
        setMenu(false);
      }
      if (typing) return;
      if ((e.metaKey || e.ctrlKey) && e.key === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      }
      if (e.key === "v") setTool("select");
      if (e.key === "h") setTool("hand");
      if (e.key === "?") setDialog({ type: "help" });
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [undo, redo]);
  const layout = useMemo(
    () => (map ? createAlignedMapLayout(map) : { nodes: [], edges: [] }),
    [map],
  );
  useEffect(() => {
    setNodes((old) => {
      const selected = new Set(old.filter((n) => n.selected).map((n) => n.id));
      return layout.nodes.map((n) => ({
        ...n,
        selected: selected.has(n.id),
        data: {
          ...n.data,
          search,
          editing,
          add,
          finishEditing,
        },
      }));
    });
  }, [layout, search, editing, add, finishEditing]);
  const edges = useMemo(
    () => routeMapEdges(nodes, layout.edges),
    [nodes, layout.edges],
  );
  const onNodesChange: OnNodesChange<MapNode> = (changes) =>
    setNodes((ns) => applyNodeChanges(changes, ns));
  function exportMap() {
    if (!map) return;
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(map, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "mind-tree.json";
    a.click();
    URL.revokeObjectURL(url);
    setMenu(false);
    notify("Your map has been exported.");
  }
  async function importMap(file: File) {
    try {
      const data = JSON.parse(await file.text());
      if (!validMap(data)) throw Error();
      change((m) => Object.assign(m, data));
      notify("Map imported successfully.");
      flow.fitView({ padding: 0.12 });
    } catch {
      notify("Please choose a valid Mind Tree JSON file.");
    }
  }
  const incomplete =
    map?.branches
      .filter((b) => !b.archived && !b.detached)
      .flatMap((b) =>
        b.tasks
          .filter((t) => {
            const c = countTasks([t]);
            return c.done < c.total;
          })
          .map((t) => ({ branch: b, task: t })),
      ) || [];
  if (!map)
    return (
      <div className="loading-screen">
        <Sprout size={38} />
        {loadError ? (
          <>
            <h2>We couldn’t open your map</h2>
            <p>{loadError}</p>
            <button
              className="primary-button"
              onClick={() => location.reload()}
            >
              Try again
            </button>
          </>
        ) : (
          <>
            <h2>A little room to think.</h2>
            <Loader2 className="spin" size={20} />
          </>
        )}
      </div>
    );
  return (
    <div className="app-shell">
      <header className="topbar simplified-header">
        <a className="brand" href="/" aria-label="Mind Tree home">
          <Sprout size={29} strokeWidth={2} />
          <strong>
            Mind Tree<span className="brand-dot">.</span>
          </strong>
        </a>
        <Projects
          mode="menu"
          activeId={projectId.current}
          activeTitle={map.title}
          canSwitch={status === "saved"}
          viewAll={() => setView("Spaces")}
        />
        <nav className="top-nav" aria-label="Main navigation">
          {(
            [
              { title: "Mind Map", icon: Network },
              { title: "List", icon: List },
            ] as const
          ).map(({ title, icon: Icon }) => title === "Mind Map" || title === "List" ? (
            <a
              key={title}
              href={`${title === "List" ? "/list" : "/map"}${projectId.current === "default" ? "" : `?project=${encodeURIComponent(projectId.current)}`}`}
              title={status !== "saved" ? "Finish saving before switching views" : title}
              aria-label={title}
              aria-current={view === title ? "page" : undefined}
              aria-disabled={status !== "saved"}
              className={`top-nav-item project-view-tab ${view === title ? "active" : ""}`}
              onClick={(event) => {
                if (status !== "saved") event.preventDefault();
              }}
            >
              <Icon size={19} />
              <span>{title === "Mind Map" ? "Map" : "List"}</span>
            </a>
          ) : null)}
        </nav>
        <div className="global-search">
          <Search size={19} />
          <input
            ref={searchRef}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              if (view !== "List" && view !== "Mind Map") setView(initialView);
            }}
            placeholder="Search…"
            aria-label="Search nodes"
          />
          <kbd>⌘ K</kbd>
          {search && (
            <button
              className="icon-button"
              onClick={() => setSearch("")}
              aria-label="Clear search"
            >
              <X size={15} />
            </button>
          )}
        </div>
        <button
          className="icon-button top-share"
          title="Share this project"
          aria-label="Share this project"
          onClick={() => setSharing(true)}
        >
          <Link2 size={18} /><span>Share</span>
        </button>

        <HeaderMenu onSelect={(destination) => {
          if (destination === "Settings") setDialog({ type: "settings" });
          else { setView(destination); setSearch(""); }
        }} remaining={incomplete.length} hasUnsavedChanges={status !== "saved"} />
      </header>
      <main className="main-content">
        {view === "Mind Map" && (
          <div
            className="canvas-controls floating-map-controls"
            role="toolbar"
            aria-label="Map controls"
          >
            <div className="control-group">
              <button
                className="icon-button"
                title="Undo (⌘Z)"
                disabled={!past.length}
                onClick={undo}
              >
                <Undo2 size={19} />
              </button>
              <button
                className="icon-button"
                title="Redo (⌘⇧Z)"
                disabled={!future.length}
                onClick={redo}
              >
                <Redo2 size={19} />
              </button>
            </div>
            <div className="control-group zoom-control">
              <button
                className="icon-button"
                title="Zoom out"
                onClick={() => flow.zoomOut({ duration: 180 })}
              >
                <Minus size={18} />
              </button>
              <button
                className="zoom-value"
                title="Fit map"
                onClick={() => flow.fitView({ padding: 0.12, duration: 300 })}
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                className="icon-button"
                title="Zoom in"
                onClick={() => flow.zoomIn({ duration: 180 })}
              >
                <Plus size={18} />
              </button>
            </div>
            <div className="control-group">
              <button
                className="icon-button"
                title="Fit map to screen"
                onClick={() => flow.fitView({ padding: 0.12, duration: 350 })}
              >
                <Maximize size={18} />
              </button>
            </div>
          </div>
        )}

        {view === "Mind Map" ? (
          <>
            <div className="canvas-top">
              <div className="map-heading">
                <button
                  className={`save-status ${status === "error" ? "save-error" : ""}`}
                  title={
                    status === "error"
                      ? "Click to retry saving"
                      : storageMode === "shared"
                        ? "Saved to the shared project"
                        : storageMode === "browser"
                          ? "Saved in this browser"
                          : "Saved to data/mind-tree.json"
                  }
                  onClick={() => {
                    if (status === "error") change(() => {});
                  }}
                >
                  {status === "saving" ? (
                    <Loader2 className="spin" size={16} />
                  ) : (
                    <Cloud size={17} />
                  )}
                  <span>
                    {status === "saved"
                      ? "All changes saved"
                      : status === "saving"
                        ? "Saving…"
                        : "Save failed · Retry"}
                  </span>
                </button>
              </div>
            </div>
            <div className={`flow-canvas ${panning ? "hand-tool" : ""}`}>
              <ReactFlow<MapNode>
                nodes={nodes}
                edges={edges}
                nodeTypes={nodeTypes}
                onNodeClick={(event, node) => {
                  clearTimeout(editTimer.current);
                  if (
                    panning || event.shiftKey || event.ctrlKey || event.metaKey ||
                    (event.target as Element).closest(
                      "button:not(.task-title), input, textarea, .react-flow__handle",
                    )
                  )
                    return;
                  if (node.type === "note" || event.detail > 1) return;
                  editTimer.current = setTimeout(() => {
                    setEditing(node.data.task?.id ?? node.id);
                  }, 350);
                }}
                onNodeDoubleClick={(event, node) => {
                  clearTimeout(editTimer.current);
                  if (panning || (event.target as Element).closest(
                    "button:not(.task-title), textarea, .react-flow__handle",
                  )) return;
                  if (node.type === "note") return;
                  if (document.activeElement instanceof HTMLInputElement) {
                    document.activeElement.blur();
                  }
                  setEditing(null);
                  if (node.type === "root") setDialog({ type: "details" });
                  else if (node.type === "branch")
                    setDialog({ type: "details", branch: node.id });
                  else if (node.type === "task")
                    setDialog({
                      type: "details",
                      branch: node.data.branch!.id,
                      task: node.data.task!.id,
                    });
                }}
                onPaneClick={() => clearTimeout(editTimer.current)}
                onNodesChange={onNodesChange}
                onNodeDrag={(_, node, movedNodes) => {
                  const target =
                    movedNodes.length > 1
                      ? undefined
                      : findAttachTarget(map, node, flow.getNodes());
                  const id = target?.id ?? null;
                  if (attachTarget.current === id) return;
                  attachTarget.current = id;
                  setNodes((current) =>
                    current.map((item) => ({
                      ...item,
                      className: item.id === id ? "attach-target" : undefined,
                    })),
                  );
                }}
                onNodeDragStart={(_, n, movedNodes) => {
                  attachTarget.current = null;
                  dragOrigins.current = new Map(
                    (movedNodes.length ? movedNodes : [n]).map((node) => [
                      node.id,
                      { ...node.position },
                    ]),
                  );
                }}
                onNodeDragStop={(_, n, movedNodes) => {
                  const moved = movedNodes.length ? movedNodes : [n];
                  const changed = moved.some((node) => {
                    const start = dragOrigins.current.get(node.id);
                    return (
                      start &&
                      (start.x !== node.position.x ||
                        start.y !== node.position.y)
                    );
                  });
                  dragOrigins.current.clear();
                  const target =
                    moved.length === 1
                      ? findAttachTarget(map, n, flow.getNodes())
                      : undefined;
                  attachTarget.current = null;
                  setNodes((current) =>
                    current.map((item) => ({ ...item, className: undefined })),
                  );
                  if (!changed) return;
                  const sourceRef = treeNodeRef(n),
                    targetRef = target && treeNodeRef(target);
                  if (sourceRef && targetRef) {
                    let attached = false;
                    change((m) => {
                      attached = attachNode(m, sourceRef, targetRef);
                      if (attached) alignMapNodes(m, flow.getNodes());
                    });
                    if (attached) {
                      notify(
                        "Node attached. Undo to restore its previous parent.",
                      );
                      return;
                    }
                  }
                  change((m) => {
                    settleNodeDrop(
                      m,
                      movedNodes.length ? movedNodes : [n],
                      flow.getNodes(),
                    );
                  });
                }}
                onMove={(_, v) => {
                  viewport.current = v;
                  setZoom(v.zoom);
                }}
                onMoveEnd={(_, v) => {
                  viewport.current = v;
                  try {
                    localStorage.setItem(
                      `mind-tree-viewport:${projectId.current}`,
                      JSON.stringify(v),
                    );
                  } catch {
                    // Keep the current view in memory when browser storage is unavailable.
                  }
                }}
                panOnDrag
                panOnScroll
                panOnScrollMode={PanOnScrollMode.Free}
                panOnScrollSpeed={1}
                zoomOnScroll={false}
                zoomOnPinch
                panActivationKeyCode={dialog ? null : "Space"}
                nodesDraggable={!panning}
                nodeDragThreshold={0}
                selectionOnDrag={false}
                selectionKeyCode="Shift"
                nodesConnectable={false}
                minZoom={0.25}
                maxZoom={1.6}
                defaultViewport={viewport.current}
                fitView={!viewport.current}
                fitViewOptions={{ padding: 0.12 }}
                proOptions={{ hideAttribution: true }}
                deleteKeyCode={null}
              >
                <Background
                  variant={BackgroundVariant.Dots}
                  gap={22}
                  size={1.05}
                  color="#e0dfed"
                />
              </ReactFlow>
            </div>
            {search && (
              <div className="search-summary">
                <Search size={15} />
                {
                  attachedBranches(map)
                    .flatMap((b) => b.tasks)
                    .filter((t) =>
                      t.title.toLowerCase().includes(search.toLowerCase()),
                    ).length
                }{" "}
                matching tasks for “{search}”
                <button
                  className="icon-button"
                  onClick={() => setSearch("")}
                  aria-label="Close search"
                >
                  <X size={14} />
                </button>
              </div>
            )}
            <div className="canvas-caption">
              <span className="live-dot" /> A little clarity, one branch at a
              time.
            </div>
            <div className="floating-toolbar">
              <button
                className={`tool-button ${tool === "select" ? "selected" : ""}`}
                title="Select (V)"
                onClick={() => setTool("select")}
              >
                <MousePointer2 size={22} />
              </button>
              <button
                className={`tool-button ${tool === "hand" ? "selected" : ""}`}
                title="Pan (H)"
                onClick={() => setTool("hand")}
              >
                <Hand size={21} />
              </button>
              <div className="toolbar-divider" />
              <button
                className="tool-button"
                title="Add a branch"
                onClick={() => setDialog({ type: "branch" })}
              >
                <Network size={22} />
              </button>
              <button
                className="tool-button"
                title="Add a task"
                onClick={() =>
                  setDialog({
                    type: "task",
                    branch:
                      map.branches.find((b) => !b.archived && !b.detached)
                        ?.id || "",
                  })
                }
              >
                <Plus size={24} />
              </button>
              <div className="toolbar-divider" />
              <div className="more-wrapper">
                <button
                  className={`tool-button ${menu ? "selected" : ""}`}
                  title="More options"
                  onClick={() => setMenu(!menu)}
                >
                  <MoreHorizontal size={23} />
                </button>
                {menu && (
                  <div className="dropdown-menu">
                    <button
                      onClick={() => {
                        window.open(
                          "/progress",
                          "_blank",
                          "noopener,noreferrer",
                        );
                        setMenu(false);
                      }}
                    >
                      <Eye size={16} />
                      View progress
                    </button>
                    <button onClick={exportMap}>
                      <Download size={16} />
                      Export JSON
                    </button>
                    <button
                      onClick={() => {
                        fileRef.current?.click();
                        setMenu(false);
                      }}
                    >
                      <Upload size={16} />
                      Import JSON
                    </button>
                    <button
                      onClick={() => {
                        setDialog({ type: "help" });
                        setMenu(false);
                      }}
                    >
                      <Keyboard size={16} />
                      Keyboard shortcuts
                    </button>
                  </div>
                )}
              </div>
            </div>
            <button
              className="canvas-help icon-button"
              title="Help & shortcuts"
              onClick={() => setDialog({ type: "help" })}
            >
              <CircleHelp size={20} />
            </button>
          </>
        ) : view === "List" ? (
          <TaskList
            map={map}
            search={search}
            open={(branch, task) => setDialog({ type: "details", branch, task })}
            addTask={(branch, parent) => setDialog({ type: "task", branch, parent })}
            addBranch={() => setDialog({ type: "branch" })}
          />
        ) : (
          <div className="collection-view">
            <div className="collection-eyebrow">
              {map.workspaceName || "YOUR WORKSPACE"}
            </div>
            <h1>{view === "Spaces" ? "Projects" : view}</h1>
            <p className="collection-description">
              {view === "Spaces"
                ? "Open a project or create a new one."
                : view === "Inbox"
                  ? "A clear view of what’s still to do. One thing at a time."
                  : view === "Tags"
                    ? "Find your focus. Explore the branches of your life."
                    : "A little breathing room for the ideas you’ve put aside."}
            </p>
            {view === "Spaces" ? (
              <Projects
                mode="page"
                activeId={projectId.current}
                canSwitch={status === "saved"}
              />
            ) : view === "Inbox" ? (
              <div className="inbox-list">
                {incomplete.length ? (
                  incomplete.map(({ branch, task }) => (
                    <div className="inbox-row" key={task.id}>
                      <button
                        className="task-check"
                        title={`Complete ${task.title}`}
                        onClick={() =>
                          change((m) => {
                            const t = m.branches
                              .find((b) => b.id === branch.id)!
                              .tasks.find((t) => t.id === task.id)!;
                            t.done = true;
                            t.children?.forEach((c) => (c.done = true));
                          })
                        }
                      />
                      <button
                        onClick={() =>
                          setDialog({
                            type: "task",
                            branch: branch.id,
                            task: task.id,
                          })
                        }
                      >
                        {task.title}
                      </button>
                      <span
                        className="branch-tag"
                        style={{
                          color: branch.color,
                          background: `${branch.color}12`,
                        }}
                      >
                        {branch.title}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="empty-state">
                    <Check size={35} />
                    <h2>Room for a little celebration.</h2>
                    <p>You’re all caught up.</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="branch-grid">
                {map.branches
                  .filter((b) =>
                    view === "Archive" ? b.archived : !b.archived,
                  )
                  .map((b) => {
                    const Icon = icons[b.icon] || Leaf;
                    const stats = countTasks(b.tasks);
                    return (
                      <div className="branch-card" key={b.id}>
                        <div className="branch-card-head">
                          <Icon size={25} style={{ color: b.color }} />
                          <strong>{b.title}</strong>
                          <button
                            className="icon-button"
                            title={
                              view === "Archive"
                                ? "Restore branch"
                                : "Edit branch"
                            }
                            onClick={() =>
                              view === "Archive"
                                ? change((m) => {
                                    m.branches.find(
                                      (v) => v.id === b.id,
                                    )!.archived = false;
                                    m.branches.find(
                                      (v) => v.id === b.id,
                                    )!.detached = false;
                                  })
                                : setDialog({ type: "branch", id: b.id })
                            }
                          >
                            {view === "Archive" ? (
                              <RotateCcw size={17} />
                            ) : (
                              <Pencil size={17} />
                            )}
                          </button>
                        </div>
                        <p>
                          {stats.done} of {stats.total} tasks completed
                        </p>
                        <Progress {...stats} />
                        <button
                          className="text-button"
                          onClick={() => {
                            if (b.archived || b.detached)
                              change((m) => {
                                m.branches.find(
                                  (v) => v.id === b.id,
                                )!.archived = false;
                                m.branches.find(
                                  (v) => v.id === b.id,
                                )!.detached = false;
                              });
                            setView("Mind Map");
                            setTimeout(
                              () =>
                                flow.fitView({
                                  nodes: [{ id: b.id }],
                                  padding: 0.5,
                                  duration: 350,
                                  maxZoom: 1,
                                }),
                              200,
                            );
                          }}
                        >
                          Explore branch <ChevronRight size={15} />
                        </button>
                      </div>
                    );
                  })}
                {view === "Archive" &&
                  !map.branches.some((b) => b.archived) && (
                    <div className="empty-state">
                      <Archive size={35} />
                      <h2>Nothing tucked away yet.</h2>
                      <p>Archived branches will live here.</p>
                    </div>
                  )}
              </div>
            )}
          </div>
        )}
      </main>
      <input
        type="file"
        ref={fileRef}
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          if (e.target.files?.[0]) void importMap(e.target.files[0]);
          e.target.value = "";
        }}
      />
      {toast && (
        <div className="toast">
          <Check size={17} />
          {toast}
        </div>
      )}
      {sharing && (
        <ShareProject
          project={projectId.current}
          title={map.title}
          saved={status === "saved"}
          close={() => setSharing(false)}
        />
      )}
      {dialog?.type === "details" &&
        (() => {
          const branch = map.branches.find((b) => b.id === dialog.branch);
          const node = dialog.task
            ? findTask(branch?.tasks ?? [], dialog.task)
            : (branch ?? map);
          if (!node) return null;
          return (
            <NodeDetails
              key={`${dialog.branch ?? "root"}:${dialog.task ?? ""}`}
              node={node}
              subtaskLimit={branch && dialog.task ? taskAddError(branch, dialog.task) : undefined}
              addSubtask={branch && dialog.task ? (title) => {
                change((m) => { appendTask(m, branch.id, { id: uid(), title, done: false, createdAt: new Date().toISOString() }, dialog.task); });
              } : undefined}
              close={() => setDialog(null)}
              save={(content) => {
                change((m) => {
                  const b = m.branches.find(
                    (item) => item.id === dialog.branch,
                  );
                  const target = dialog.task
                    ? findTask(b?.tasks ?? [], dialog.task)
                    : (b ?? m);
                  if (target) Object.assign(target, content);
                });
                setDialog(null);
              }}
            />
          );
        })()}
      {dialog && dialog.type !== "details" && (
        <MapDialog
          dialog={dialog}
          storageMode={storageMode}
          close={() => setDialog(null)}
          map={map}
          change={change}
          notify={notify}
        />
      )}
    </div>
  );
}
function MapDialog({
  dialog,
  storageMode,
  close,
  map,
  change,
  notify,
}: {
  dialog: Exclude<NonNullable<Dialog>, { type: "details" }>;
  storageMode: StorageMode;
  close: () => void;
  map: MindMap;
  change: (fn: (m: MindMap) => void) => void;
  notify: (s: string) => void;
}) {
  const branch =
    "id" in dialog
      ? map.branches.find((b) => b.id === dialog.id)
      : "branch" in dialog
        ? map.branches.find((b) => b.id === dialog.branch)
        : undefined;
  const task =
    dialog.type === "task"
      ? findTask(branch?.tasks ?? [], dialog.task)
      : undefined;
  const parentId = dialog.type === "task" ? dialog.parent : undefined;
  const parent = parentId ? findTask(branch?.tasks ?? [], parentId) : undefined;
  const [title, setTitle] = useState(
    task?.title || (dialog.type === "branch" ? branch?.title : "") || "",
  );
  const [color, setColor] = useState(branch?.color || colors[0]);
  const [icon, setIcon] = useState(branch?.icon || "leaf");
  const [side, setSide] = useState<"left" | "right">(branch?.side || "right");
  const [branchId, setBranchId] = useState(
    branch?.id ||
      map.branches.find((b) => !b.archived && !b.detached)?.id ||
      "",
  );
  const [tags, setTags] = useState(task?.tags?.join(", ") ?? "");
  const [status, setTaskStatusValue] = useState<TaskStatus>(task ? taskStatus(task) : "todo");
  const [subtask, setSubtask] = useState("");
  const [mapTitle, setMapTitle] = useState(map.title);
  const [workspaceName, setWorkspaceName] = useState(
    map.workspaceName || "My Space",
  );
  const [error, setError] = useState("");
  const modalRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const contain = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const items = Array.from(
        modalRef.current?.querySelectorAll<HTMLElement>(
          "button:not([disabled]),input,select,textarea",
        ) || [],
      );
      const first = items[0],
        last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", contain);
    return () => {
      document.removeEventListener("keydown", contain);
      opener?.focus();
    };
  }, []);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setError("Give this a name to keep going.");
      return;
    }
    if (dialog.type === "branch") {
      change((m) => {
        if (branch) {
          const b = m.branches.find((b) => b.id === branch.id)!;
          Object.assign(b, { title: title.trim(), color, icon, side });
          if (side !== branch.side) b.position.x = side === "left" ? 0 : 880;
        } else {
          const siblings = m.branches.filter(
            (b) => b.side === side && !b.archived,
          );
          m.branches.push({
            id: uid(), createdAt: new Date().toISOString(),
            title: title.trim(),
            color,
            icon,
            side,
            position: {
              x: side === "left" ? 0 : 880,
              y: siblings.length
                ? Math.max(...siblings.map((b) => b.position.y)) + 250
                : 0,
            },
            tasks: [],
            collapsed: false,
            archived: false,
          });
        }
      });
      close();
    }
    if (dialog.type === "task") {
      if (!branchId) {
        setError("Add a branch before adding a task.");
        return;
      }
      const parsedTags = [...new Set(tags.split(",").map((tag) => tag.trim()).filter(Boolean))];
      if (parsedTags.length > 20 || parsedTags.some((tag) => tag.length > 40)) {
        setError("Use up to 20 tags, with at most 40 characters each.");
        return;
      }
      const destination = map.branches.find((b) => b.id === branchId);
      const addError = !task && destination ? taskAddError(destination, parentId) : undefined;
      if (!destination || addError) {
        setError(addError || "Choose a valid section.");
        return;
      }
      change((m) => {
        const b = m.branches.find((b) => b.id === branchId)!;
        if (task) {
          const target = findTask(b.tasks, task.id)!;
          target.title = title.trim();
          target.tags = parsedTags;
          if (status !== taskStatus(target)) setTaskStatus(target, status);
        } else {
          appendTask(m, branchId, { id: uid(), createdAt: new Date().toISOString(), title: title.trim(), tags: parsedTags, done: status === "done", status: status === "done" ? "todo" : status }, parentId);
        }
      });
      close();
    }
  }
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section
        ref={modalRef}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
      >
        <button
          className="modal-close icon-button"
          title="Close"
          onClick={close}
        >
          <X size={20} />
        </button>
        {dialog.type === "branch" ? (
          <>
            <div
              className="modal-symbol"
              style={{ color, background: `${color}12` }}
            >
              <Network size={27} />
            </div>
            <h2 id="dialog-title">
              {branch ? "A little fine-tuning." : "Grow a new branch."}
            </h2>
            <p className="modal-description">
              Give your next focus a place on the map.
            </p>
            <form onSubmit={submit}>
              <label>
                Branch name
                <input
                  autoFocus
                  maxLength={80}
                  placeholder="e.g. A new adventure"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setError("");
                  }}
                />
              </label>
              <label>
                Choose a color
                <div className="color-options">
                  {colors.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Color ${c}`}
                      className={color === c ? "color-selected" : ""}
                      style={{ background: c }}
                      onClick={() => setColor(c)}
                    >
                      {color === c && <Check size={17} />}
                    </button>
                  ))}
                </div>
              </label>
              <label>
                Make it yours
                <div className="icon-options">
                  {Object.entries(icons).map(([name, Icon]) => (
                    <button
                      key={name}
                      type="button"
                      title={name}
                      className={icon === name ? "chosen" : ""}
                      onClick={() => setIcon(name)}
                    >
                      <Icon size={22} />
                    </button>
                  ))}
                </div>
              </label>
              <label>
                Position
                <div className="segmented">
                  <button
                    type="button"
                    className={side === "left" ? "chosen" : ""}
                    onClick={() => setSide("left")}
                  >
                    Left of center
                  </button>
                  <button
                    type="button"
                    className={side === "right" ? "chosen" : ""}
                    onClick={() => setSide("right")}
                  >
                    Right of center
                  </button>
                </div>
              </label>
              {error && <p className="form-error">{error}</p>}
              {branch && !branch.archived && (
                <button
                  type="button"
                  className="detach-dialog-button"
                  onClick={() => {
                    change((m) =>
                      setBranchDetached(m, branch.id, !branch.detached),
                    );
                    notify(
                      branch.detached
                        ? "Branch restored to the map."
                        : "Branch detached. Use Undo to restore it.",
                    );
                    close();
                  }}
                >
                  {branch.detached ? (
                    <RotateCcw size={17} />
                  ) : (
                    <Unplug size={17} />
                  )}{" "}
                  {branch.detached
                    ? "Restore to map"
                    : "Detach branch and its tasks"}
                </button>
              )}
              <div className="modal-actions">
                {branch && (
                  <button
                    type="button"
                    className="danger-button"
                    onClick={() => {
                      change((m) => {
                        m.branches.find((b) => b.id === branch.id)!.archived =
                          true;
                      });
                      notify("Branch moved to Archive.");
                      close();
                    }}
                  >
                    <Archive size={16} />
                    Archive
                  </button>
                )}
                <button className="primary-button" type="submit">
                  {branch ? "Save changes" : "Create branch"}
                  <Plus size={17} />
                </button>
              </div>
            </form>
          </>
        ) : dialog.type === "task" ? (
          <>
            <div className="modal-symbol">
              <Check size={27} />
            </div>
            <h2 id="dialog-title">
              {parentId ? "Add subtask" : task ? "One step closer." : "Make a little progress."}
            </h2>
            <p className="modal-description">
              {parentId ? `Create a subtask under ${parent?.title ?? "this task"}.` : "Big things start with a small, doable task."}
            </p>
            <form onSubmit={submit}>
              <label>
                Task name
                <input
                  autoFocus
                  maxLength={160}
                  placeholder="What would you like to do?"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setError("");
                  }}
                />
              </label>
              <label>
                Status
                <select value={status} onChange={(event) => setTaskStatusValue(event.target.value as TaskStatus)}>
                  {Object.entries(taskStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label>
                Tags
                <input value={tags} onChange={(event) => setTags(event.target.value)} placeholder="e.g. Work, Urgent" aria-describedby="task-tags-help" />
                <small id="task-tags-help">Separate tags with commas. Up to 20 tags, 40 characters each.</small>
              </label>
              {!task && !parentId && (
                <label>
                  Branch
                  <select
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                  >
                    {map.branches
                      .filter((b) => !b.archived && !b.detached)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.title}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              {task && (
                <div className="subtask-section">
                  <div className="field-label">SMALLER STEPS</div>
                  <div className="subtask-add">
                    <input
                      maxLength={160}
                      placeholder="Break it into a smaller step…"
                      value={subtask}
                      onChange={(e) => setSubtask(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          if (subtask.trim()) {
                            change((m) => {
                              const t = findTask(
                                m.branches.find((b) => b.id === branchId)!
                                  .tasks,
                                task.id,
                              )!;
                              t.collapsed = false;
                              t.children = [
                                ...(t.children || []),
                                {
                                  id: uid(), createdAt: new Date().toISOString(),
                                  title: subtask.trim(),
                                  done: false,
                                },
                              ];
                            });
                            setSubtask("");
                          }
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="icon-button"
                      title="Add step"
                      disabled={!subtask.trim()}
                      onClick={() => {
                        change((m) => {
                          const t = findTask(
                            m.branches.find((b) => b.id === branchId)!.tasks,
                            task.id,
                          )!;
                          t.collapsed = false;
                          t.children = [
                            ...(t.children || []),
                            { id: uid(), createdAt: new Date().toISOString(), title: subtask.trim(), done: false },
                          ];
                        });
                        setSubtask("");
                      }}
                    >
                      <Plus size={20} />
                    </button>
                  </div>
                </div>
              )}
              {error && <p className="form-error">{error}</p>}
              <div className="modal-actions">
                {task && (
                  <button
                    type="button"
                    className="danger-button"
                    onClick={() => {
                      change((m) => {
                        const b = m.branches.find((b) => b.id === branchId)!;
                        b.tasks = removeTask(b.tasks, task.id);
                      });
                      close();
                    }}
                  >
                    <Trash2 size={16} />
                    Delete task
                  </button>
                )}
                <button className="primary-button" type="submit">
                  {task ? "Save changes" : parentId ? "Add subtask" : "Add task"}
                  <Check size={17} />
                </button>
              </div>
            </form>
          </>
        ) : dialog.type === "settings" ? (
          <>
            <div className="modal-symbol">
              <Settings size={27} />
            </div>
            <h2 id="dialog-title">Your little corner.</h2>
            <p className="modal-description">
              A workspace that feels like you.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (mapTitle.trim() && workspaceName.trim()) {
                  change((m) => {
                    m.title = mapTitle.trim();
                    m.workspaceName = workspaceName.trim();
                  });
                  close();
                }
              }}
            >
              <label>
                Workspace name
                <input
                  maxLength={60}
                  value={workspaceName}
                  onChange={(e) => setWorkspaceName(e.target.value)}
                  required
                />
              </label>
              <label>
                Project name
                <input
                  autoFocus
                  maxLength={60}
                  value={mapTitle}
                  onChange={(e) => setMapTitle(e.target.value)}
                />
              </label>
              <div className="storage-info">
                <Database size={22} />
                <div>
                  <strong>
                    {storageMode === "shared"
                      ? "Shared project storage"
                      : storageMode === "browser"
                        ? "Browser JSON storage"
                        : "Local JSON storage"}
                  </strong>
                  <p>
                    {storageMode === "shared" ? (
                      "Your updates save to the shared project and appear in the CEO’s progress view."
                    ) : storageMode === "browser" ? (
                      "Your map saves automatically in this browser."
                    ) : (
                      <>
                        Your map is saved automatically to
                        <br />
                        <code>data/mind-tree.json</code>
                      </>
                    )}
                  </p>
                </div>
                <span className="local-badge">
                  {storageMode === "shared" ? "SHARED" : "LOCAL"}
                </span>
              </div>
              <p className="settings-hint">
                {storageMode === "shared"
                  ? "Use the share button to copy a read-only progress link. Only your editor link can change the project."
                  : storageMode === "browser"
                    ? "Edits stay in this browser and don’t sync across devices. Export JSON from the toolbar to back up or transfer your map."
                    : "Everything stays on this computer. Export a JSON copy from the canvas toolbar whenever you need a backup."}
              </p>
              <div className="modal-actions">
                <button className="primary-button" type="submit">
                  Save preferences
                  <Check size={17} />
                </button>
              </div>
            </form>
          </>
        ) : dialog.type === "help" ? (
          <>
            <div className="modal-symbol">
              <Keyboard size={27} />
            </div>
            <h2 id="dialog-title">A few handy shortcuts.</h2>
            <p className="modal-description">More flow. Fewer clicks.</p>
            <div className="shortcut-list">
              {[
                ["Search tasks", "⌘ / Ctrl K"],
                ["Undo", "⌘ / Ctrl Z"],
                ["Redo", "⌘ / Ctrl ⇧ Z"],
                ["Select tool", "V"],
                ["Pan tool", "H"],
                ["Temporary pan", "Hold Space + drag"],
                ["Box select", "Shift + drag"],
                ["Close dialog", "Esc"],
              ].map(([label, key]) => (
                <div key={label}>
                  <span>{label}</span>
                  <kbd>{key}</kbd>
                </div>
              ))}
            </div>
            <div className="help-tip">
              <MousePointer2 size={20} />
              <p>
                Drag tasks independently. Drag a category to carry its tasks, or
                the center to move the tree. Click a node to edit its title, or
                double-click to open its details. Use + to add smaller steps. Two-finger scroll pans
                in any direction; pinch to zoom. Drag empty canvas to pan, or
                hold Space and drag over a node. Hold Shift and drag to select
                multiple nodes.
              </p>
            </div>
          </>
        ) : (
          <>
            <div className="modal-symbol">
              <Bell size={27} />
            </div>
            <h2 id="dialog-title">Look at you grow.</h2>
            <p className="modal-description">
              Every checked box is a little win.
            </p>
            <div className="activity-card">
              <div className="activity-check">
                <Check size={24} />
              </div>
              <div>
                <strong>
                  {
                    countTasks(
                      map.branches
                        .filter((b) => !b.archived && !b.detached)
                        .flatMap((b) => b.tasks),
                    ).done
                  }{" "}
                  tasks completed
                </strong>
                <p>Across your goals. Keep the momentum going.</p>
              </div>
            </div>
            <div className="storage-info">
              <Cloud size={22} />
              <div>
                <strong>A space that stays with you</strong>
                <p>Your changes save automatically on this computer.</p>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
export default function MindTree({ initialView = "Mind Map" }: { initialView?: ProjectView }) {
  return (
    <ReactFlowProvider>
      <MindTreeApp initialView={initialView} />
    </ReactFlowProvider>
  );
}
