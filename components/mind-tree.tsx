"use client";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  BackgroundVariant,
  Handle,
  Position,
  useReactFlow,
  useKeyPress,
  type NodeProps,
  type Node,
  type OnNodesChange,
  applyNodeChanges,
} from "@xyflow/react";
import {
  Sprout,
  Network,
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
  PanelRight,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useMap } from "@/lib/store";
import {
  type Branch,
  type Task,
  type MindMap,
  countTasks,
  percent,
  uid,
  validMap,
  attachedBranches,
  setBranchDetached,
} from "@/lib/model";
import { createMapLayout, persistNodePositions } from "@/lib/map-layout";
import { loadMap, saveMap, type StorageMode } from "@/lib/map-persistence";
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
  | { type: "branch"; id?: string }
  | { type: "task"; branch: string; task?: string }
  | { type: "settings" }
  | { type: "help" }
  | { type: "notifications" }
  | null;
type UIData = {
  branch?: Branch;
  task?: Task;
  map?: MindMap;
  text?: string;
  open: (dialog: Dialog) => void;
  search: string;
};
type MapNode = Node<UIData>;
function Progress({ done, total }: { done: number; total: number }) {
  return (
    <div className="progress-track">
      <span style={{ width: `${percent(done, total)}%` }} />
    </div>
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
      onDoubleClick={() => data.open({ type: "branch", id: b.id })}
    >
      <Handle
        type="target"
        position={b.side === "left" ? Position.Right : Position.Left}
        style={{ background: b.color }}
      />
      <Icon className="category-icon" size={29} strokeWidth={1.8} />
      <div className="category-info">
        <strong title={b.title}>{b.title}</strong>
        <span>
          {percent(stats.done, stats.total)}% <i>·</i> {stats.done}/
          {stats.total}
        </span>
        <Progress {...stats} />
      </div>
      <button
        className="icon-button collapse nodrag"
        title={b.collapsed ? "Expand branch" : "Collapse branch"}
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
      <Handle
        id="tasks"
        type="source"
        position={b.side === "left" ? Position.Left : Position.Right}
        style={{ background: b.color }}
      />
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
  const match =
    data.search && task.title.toLowerCase().includes(data.search.toLowerCase());
  return (
    <div
      className={`task-row ${done ? "is-done" : ""} ${match ? "search-match" : ""} ${selected ? "task-selected" : ""}`}
    >
      <Handle
        type="target"
        position={b.side === "left" ? Position.Right : Position.Left}
        style={{ background: b.color }}
      />
      <button
        className={`nodrag ${nested ? "project-toggle" : `task-check ${done ? "checked" : ""}`}`}
        aria-label={
          nested
            ? `Open ${task.title}`
            : `${done ? "Uncheck" : "Complete"} ${task.title}`
        }
        onClick={() =>
          nested
            ? data.open({ type: "task", branch: b.id, task: task.id })
            : change((m) => {
                const t = m.branches
                  .find((v) => v.id === b.id)!
                  .tasks.find((t) => t.id === task.id)!;
                t.done = !t.done;
              })
        }
      >
        {nested ? (
          <ChevronRight size={17} fill="currentColor" />
        ) : (
          done && <Check size={13} strokeWidth={3} />
        )}
      </button>
      <button
        className="task-title"
        title={task.title}
        onClick={() => data.open({ type: "task", branch: b.id, task: task.id })}
      >
        {task.title}
      </button>
      {nested && (
        <span className={done ? "count-done" : "task-count"}>
          {stats.done}/{stats.total}
        </span>
      )}
    </div>
  );
}
function AddTaskNode({ data }: NodeProps<MapNode>) {
  const b = data.branch!;
  return (
    <button
      className="add-task nodrag"
      onClick={() => data.open({ type: "task", branch: b.id })}
    >
      <Handle
        type="target"
        position={b.side === "left" ? Position.Right : Position.Left}
        style={{ background: b.color }}
      />
      <Plus size={16} />
      Add task
    </button>
  );
}
function RootNode({ data }: NodeProps<MapNode>) {
  const m = data.map!;
  const stats = countTasks(attachedBranches(m).flatMap((b) => b.tasks));
  return (
    <div
      className="root-node"
      onDoubleClick={() => data.open({ type: "settings" })}
    >
      <Handle id="left" type="source" position={Position.Left} />
      <Leaf size={42} className="root-leaf" strokeWidth={1.6} />
      <div>
        <h1>{m.title}</h1>
        <p>
          {percent(stats.done, stats.total)}% <span>·</span> {stats.done}/
          {stats.total}
        </p>
        <Progress {...stats} />
      </div>
      <Handle id="right" type="source" position={Position.Right} />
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
  addTask: AddTaskNode,
  root: RootNode,
  note: NoteNode,
};
function SectionsPanel({
  map,
  panelRef,
  dragging,
  over,
  onClose,
  onAdd,
  onDetach,
  onRestore,
  onEdit,
}: {
  map: MindMap;
  panelRef: React.RefObject<HTMLElement | null>;
  dragging: boolean;
  over: boolean;
  onClose: () => void;
  onAdd: () => void;
  onDetach: (id: string) => void;
  onRestore: (id: string) => void;
  onEdit: (id: string) => void;
}) {
  const active = attachedBranches(map);
  const detached = map.branches.filter((b) => !b.archived && b.detached);
  const stats = countTasks(active.flatMap((b) => b.tasks));
  return (
    <aside
      ref={panelRef}
      className={`sections-panel ${dragging ? "is-dragging" : ""} ${over ? "drop-hover" : ""}`}
      aria-label="Map sections and detached branches"
    >
      <div className="sections-header">
        <div className="sections-map-icon">
          <Leaf size={23} />
        </div>
        <div>
          <h2>{map.title}</h2>
          <p>
            {active.length} sections · {stats.done}/{stats.total} tasks
          </p>
        </div>
        <button
          className="icon-button"
          title="Hide sections panel"
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </div>
      <div className="sections-progress">
        <Progress {...stats} />
        <strong>{percent(stats.done, stats.total)}%</strong>
      </div>
      <div className="sections-list-header">
        <h3>Sections</h3>
        <button onClick={onAdd}>
          <Plus size={16} />
          Add section
        </button>
      </div>
      <div className="section-cards">
        {active.map((b) => {
          const Icon = icons[b.icon] || Leaf;
          const c = countTasks(b.tasks);
          return (
            <div className="section-card" key={b.id}>
              <div
                className="section-card-icon"
                style={{ color: b.color, background: `${b.color}18` }}
              >
                <Icon size={20} />
              </div>
              <button
                className="section-name"
                title={`Edit ${b.title}`}
                onClick={() => onEdit(b.id)}
              >
                {b.title}
              </button>
              <span
                className={`section-task-count ${c.total && c.done === c.total ? "complete" : ""}`}
              >
                {c.done}/{c.total}
              </span>
              <button
                className="icon-button detach-action"
                title={`Detach ${b.title}`}
                aria-label={`Detach ${b.title}`}
                onClick={() => onDetach(b.id)}
              >
                <Unplug size={17} />
              </button>
            </div>
          );
        })}
        {!active.length && (
          <p className="sections-empty">
            Your map is taking a breather. Restore a branch below or add a new
            section.
          </p>
        )}
      </div>
      <div className="detach-drop-zone" role="status" aria-live="polite">
        <Download size={21} />
        <span>
          {over
            ? "Release to detach this branch"
            : dragging
              ? "Drop branch here to detach"
              : "Drop a branch here to detach"}
        </span>
      </div>
      <div className="sections-list-header detached-heading">
        <h3>
          Detached <span>{detached.length}</span>
        </h3>
      </div>
      <p className="detached-hint">
        Kept safe with all their tasks. Restore any time.
      </p>
      <div className="section-cards detached-cards">
        {detached.map((b) => {
          const Icon = icons[b.icon] || Leaf;
          const c = countTasks(b.tasks);
          return (
            <div
              className="section-card detached-card"
              key={b.id}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData("application/mindtree-branch", b.id);
                e.dataTransfer.effectAllowed = "move";
              }}
            >
              <div className="detached-card-main">
                <div
                  className="section-card-icon"
                  style={{ color: b.color, background: `${b.color}18` }}
                >
                  <Icon size={20} />
                </div>
                <button
                  className="section-name"
                  title={`Edit ${b.title}`}
                  onClick={() => onEdit(b.id)}
                >
                  {b.title}
                </button>
                <span className="section-task-count">
                  {c.done}/{c.total}
                </span>
              </div>
              <button
                className="restore-section"
                onClick={() => onRestore(b.id)}
              >
                <RotateCcw size={15} />
                Restore to map
              </button>
            </div>
          );
        })}
        {!detached.length && (
          <div className="detached-empty">
            <Unplug size={23} />
            <p>No detached branches</p>
            <span>
              Use a section’s detach button or drag a branch into this panel.
            </span>
          </div>
        )}
      </div>
      {detached.length > 0 && (
        <p className="detached-footnote">
          Detached tasks don’t count toward map progress. You can also drag a
          detached card back onto the canvas.
        </p>
      )}
    </aside>
  );
}
function MindTreeApp() {
  const { map, setInitial, change, undo, redo, past, future } = useMap();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [view, setView] = useState("Mind Map");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"saved" | "saving" | "error">("saved");
  const [loadError, setLoadError] = useState("");
  const [storageMode, setStorageMode] = useState<StorageMode>("file");
  const [tool, setTool] = useState("select");
  const spacePressed = useKeyPress("Space", {
    actInsideInputWithModifier: false,
  });
  const panning = !dialog && (spacePressed || tool === "hand");
  const [menu, setMenu] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [sectionsOpen, setSectionsOpen] = useState(true);
  useEffect(() => {
    if (window.matchMedia("(max-width: 700px)").matches) setSectionsOpen(false);
  }, []);
  const [draggingBranch, setDraggingBranch] = useState<string | null>(null);
  const [overSections, setOverSections] = useState(false);
  const sectionsRef = useRef<HTMLElement>(null);
  const dragOrigins = useRef(new Map<string, { x: number; y: number }>());
  function isOverSections(event: MouseEvent | TouchEvent) {
    const point = "clientX" in event ? event : event.changedTouches[0];
    const bounds = sectionsRef.current?.getBoundingClientRect();
    return !!(
      point &&
      bounds &&
      point.clientX >= bounds.left &&
      point.clientX <= bounds.right &&
      point.clientY >= bounds.top &&
      point.clientY <= bounds.bottom
    );
  }
  function detach(id: string) {
    change((m) => setBranchDetached(m, id, true));
    setSectionsOpen(true);
    notify("Branch detached. Restore it from the Sections panel.");
  }
  function restore(id: string) {
    change((m) => setBranchDetached(m, id, false));
    notify("Branch restored with all its tasks.");
    setTimeout(() => flow.fitView({ padding: 0.12, duration: 350 }), 100);
  }
  const [nodes, setNodes] = useState<MapNode[]>([]);
  const [toast, setToast] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const initial = useRef(true);
  const saveQueue = useRef(Promise.resolve());
  const latestMap = useRef(map);
  latestMap.current = map;
  const flow = useReactFlow<MapNode>();
  const savePending = useRef(false);
  savePending.current = status !== "saved";
  useEffect(() => {
    const flush = () => {
      if (latestMap.current && savePending.current)
        void saveMap(latestMap.current, storageMode, { keepalive: true }).catch(
          () => setStatus("error"),
        );
    };
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, [storageMode]);
  const notify = (s: string) => {
    setToast(s);
    setTimeout(() => setToast(""), 3200);
  };
  useEffect(() => {
    loadMap()
      .then(({ map, mode }) => {
        setStorageMode(mode);
        setInitial(map);
      })
      .catch((e) => setLoadError(e.message));
  }, [setInitial]);
  useEffect(() => {
    if (!map) return;
    if (initial.current) {
      initial.current = false;
      return;
    }
    setStatus("saving");
    const controller = new AbortController();
    const timer = setTimeout(() => {
      saveQueue.current = saveQueue.current
        .catch(() => {})
        .then(async () => {
          try {
            await saveMap(map, storageMode, { signal: controller.signal });
            if (latestMap.current === map) setStatus("saved");
          } catch (e) {
            if ((e as Error).name !== "AbortError") setStatus("error");
          }
        });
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
    () => (map ? createMapLayout(map) : { nodes: [], edges: [] }),
    [map],
  );
  useEffect(() => {
    setNodes((old) => {
      const selected = new Set(old.filter((n) => n.selected).map((n) => n.id));
      return layout.nodes.map((n) => ({
        ...n,
        selected: selected.has(n.id),
        data: { ...n.data, open: setDialog, search },
      }));
    });
  }, [layout, search]);
  useEffect(() => {
    if (map && view === "Mind Map") {
      const timer = setTimeout(
        () => flow.fitView({ padding: 0.12, duration: 350 }),
        100,
      );
      return () => clearTimeout(timer);
    }
  }, [!!map, view, sectionsOpen, flow]);
  const edges = layout.edges;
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
      <header className="topbar">
        <a className="brand" href="/" aria-label="Mind Tree home">
          <Sprout size={29} strokeWidth={2} />
          <strong>
            Mind Tree<span className="brand-dot">.</span>
          </strong>
        </a>
        <button
          className="project-context"
          title="Open project"
          onClick={() => setView("Spaces")}
        >
          <span>{map.title}</span>
          <ChevronDown size={15} />
        </button>
        <nav className="top-nav" aria-label="Main navigation">
          {(
            [
              { title: "Mind Map", icon: Network },
              { title: "Spaces", icon: Box },
              { title: "Inbox", icon: Inbox },
              { title: "Tags", icon: Tag },
              { title: "Archive", icon: Archive },
            ] as const
          ).map(({ title, icon: Icon }) => (
            <button
              key={title}
              title={
                title === "Inbox"
                  ? `Inbox · ${incomplete.length} remaining`
                  : title
              }
              aria-label={title}
              aria-current={view === title ? "page" : undefined}
              className={`top-nav-item ${view === title ? "active" : ""}`}
              onClick={() => {
                setView(title);
                setSearch("");
              }}
            >
              <Icon size={19} />
              {title === "Inbox" && incomplete.length > 0 && (
                <span className="inbox-indicator" />
              )}
            </button>
          ))}
        </nav>
        <div className="global-search">
          <Search size={19} />
          <input
            ref={searchRef}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setView("Mind Map");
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
          className="notification icon-button"
          title="Activity"
          onClick={() => setDialog({ type: "notifications" })}
        >
          <Bell size={21} />
          <span />
        </button>
        <button
          className="icon-button top-settings"
          title="Settings"
          aria-label="Settings"
          onClick={() => setDialog({ type: "settings" })}
        >
          <Settings size={20} />
        </button>
      </header>
      <main
        className={`main-content ${view === "Mind Map" && sectionsOpen ? "with-sections" : ""}`}
      >
        {view === "Mind Map" ? (
          <>
            <div className="canvas-top">
              <div className="map-heading">
                <button
                  className="map-switcher"
                  onClick={() => setView("Spaces")}
                >
                  {map.title}
                  <ChevronDown size={17} />
                </button>
                <button
                  className={`save-status ${status === "error" ? "save-error" : ""}`}
                  title={
                    status === "error"
                      ? "Click to retry saving"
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
              <div className="canvas-controls">
                <div className="control-group panel-toggle-group">
                  <button
                    className={`icon-button ${sectionsOpen ? "panel-active" : ""}`}
                    title={
                      sectionsOpen
                        ? "Hide sections panel"
                        : "Show sections panel"
                    }
                    aria-expanded={sectionsOpen}
                    onClick={() => setSectionsOpen(!sectionsOpen)}
                  >
                    <PanelRight size={18} />
                  </button>
                </div>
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
                    onClick={() =>
                      flow.fitView({ padding: 0.12, duration: 300 })
                    }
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
                    onClick={() =>
                      flow.fitView({ padding: 0.12, duration: 350 })
                    }
                  >
                    <Maximize size={18} />
                  </button>
                </div>
              </div>
            </div>
            <div
              className={`flow-canvas ${panning ? "hand-tool" : ""}`}
              onDragOver={(e) => {
                if (
                  e.dataTransfer.types.includes("application/mindtree-branch")
                ) {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                }
              }}
              onDrop={(e) => {
                const id = e.dataTransfer.getData(
                  "application/mindtree-branch",
                );
                if (
                  map.branches.some(
                    (b) => b.id === id && b.detached && !b.archived,
                  )
                ) {
                  e.preventDefault();
                  restore(id);
                }
              }}
            >
              <ReactFlow<MapNode>
                nodes={nodes}
                edges={edges}
                nodeTypes={nodeTypes}
                onNodesChange={onNodesChange}
                onNodeDragStart={(_, n, movedNodes) => {
                  dragOrigins.current = new Map(
                    (movedNodes.length ? movedNodes : [n]).map((node) => [
                      node.id,
                      { ...node.position },
                    ]),
                  );
                  if (n.type === "branch") setDraggingBranch(n.id);
                }}
                onNodeDrag={(event, n) => {
                  if (n.type === "branch")
                    setOverSections(isOverSections(event));
                }}
                onNodeDragStop={(event, n, movedNodes) => {
                  const dropped = n.type === "branch" && isOverSections(event);
                  setDraggingBranch(null);
                  setOverSections(false);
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
                  if (!changed) return;
                  if (dropped) {
                    detach(n.id);
                    return;
                  }
                  change((m) =>
                    persistNodePositions(
                      m,
                      movedNodes.length ? movedNodes : [n],
                    ),
                  );
                }}
                autoPanOnNodeDrag={!draggingBranch}
                onMove={(_, v) => setZoom(v.zoom)}
                panOnDrag
                panActivationKeyCode={dialog ? null : "Space"}
                nodesDraggable={!panning}
                nodeDragThreshold={0}
                selectionOnDrag={false}
                selectionKeyCode="Shift"
                nodesConnectable={false}
                minZoom={0.25}
                maxZoom={1.6}
                fitView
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
            {sectionsOpen && (
              <SectionsPanel
                map={map}
                panelRef={sectionsRef}
                dragging={!!draggingBranch}
                over={overSections}
                onClose={() => setSectionsOpen(false)}
                onAdd={() => setDialog({ type: "branch" })}
                onDetach={detach}
                onRestore={restore}
                onEdit={(id) => setDialog({ type: "branch", id })}
              />
            )}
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
              <button
                className="tool-button"
                title="Add a note"
                onClick={() => {
                  const p = flow.screenToFlowPosition({
                    x: window.innerWidth / 2,
                    y: window.innerHeight / 2,
                  });
                  change((m) =>
                    m.notes.push({
                      id: uid(),
                      text: "",
                      position: { x: p.x, y: p.y + 130 },
                    }),
                  );
                }}
              >
                <StickyNote size={21} />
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
        ) : (
          <div className="collection-view">
            <div className="collection-eyebrow">
              {map.workspaceName || "YOUR WORKSPACE"}
            </div>
            <h1>{view}</h1>
            <p className="collection-description">
              {view === "Spaces"
                ? "A home for every idea, and space for what’s next."
                : view === "Inbox"
                  ? "A clear view of what’s still to do. One thing at a time."
                  : view === "Tags"
                    ? "Find your focus. Explore the branches of your life."
                    : "A little breathing room for the ideas you’ve put aside."}
            </p>
            {view === "Spaces" ? (
              <div className="spaces-grid">
                <button
                  className="space-card"
                  onClick={() => setView("Mind Map")}
                >
                  <div className="space-preview">
                    <div className="mini-root">
                      <Leaf size={26} />
                    </div>
                    <span className="mini-node one" />
                    <span className="mini-node two" />
                    <span className="mini-node three" />
                    <span className="mini-node four" />
                  </div>
                  <div className="space-card-info">
                    <div>
                      <strong>{map.title}</strong>
                      <span>
                        {
                          map.branches.filter((b) => !b.archived && !b.detached)
                            .length
                        }{" "}
                        branches ·{" "}
                        {
                          countTasks(
                            map.branches
                              .filter((b) => !b.archived && !b.detached)
                              .flatMap((b) => b.tasks),
                          ).total
                        }{" "}
                        tasks
                      </span>
                    </div>
                    <ArrowUpRight size={20} />
                  </div>
                </button>
                <button
                  className="space-card add-space"
                  onClick={() => setView("Mind Map")}
                >
                  <Network size={30} />
                  <strong>Keep growing your map</strong>
                  <span>Connect a new thought to your goals</span>
                </button>
              </div>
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
      {dialog && (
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
  dialog: NonNullable<Dialog>;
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
      ? branch?.tasks.find((t) => t.id === dialog.task)
      : undefined;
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
  const currentBranch = map.branches.find((b) => b.id === branchId);
  const currentTask =
    dialog.type === "task"
      ? currentBranch?.tasks.find((t) => t.id === dialog.task)
      : undefined;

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
            id: uid(),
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
      change((m) => {
        const b = m.branches.find((b) => b.id === branchId)!;
        if (task) {
          b.tasks.find((t) => t.id === task.id)!.title = title.trim();
        } else {
          b.tasks.push({ id: uid(), title: title.trim(), done: false });
          b.collapsed = false;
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
                        : "Branch detached. Restore it from the Sections panel.",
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
              {task ? "One step closer." : "Make a little progress."}
            </h2>
            <p className="modal-description">
              Big things start with a small, doable task.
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
              {!task && (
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
                  {currentTask?.children?.map((t) => (
                    <div className="subtask-row" key={t.id}>
                      <button
                        type="button"
                        className={`task-check ${t.done ? "checked" : ""}`}
                        aria-label={`Toggle ${t.title}`}
                        onClick={() =>
                          change((m) => {
                            const child = m.branches
                              .find((b) => b.id === branchId)!
                              .tasks.find((t) => t.id === task.id)!
                              .children!.find((c) => c.id === t.id)!;
                            child.done = !child.done;
                          })
                        }
                      >
                        {t.done && <Check size={13} />}
                      </button>
                      <span>{t.title}</span>
                      <button
                        type="button"
                        className="icon-button"
                        title="Delete step"
                        onClick={() =>
                          change((m) => {
                            const parent = m.branches
                              .find((b) => b.id === branchId)!
                              .tasks.find((t) => t.id === task.id)!;
                            parent.children = parent.children!.filter(
                              (c) => c.id !== t.id,
                            );
                          })
                        }
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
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
                              const t = m.branches
                                .find((b) => b.id === branchId)!
                                .tasks.find((t) => t.id === task.id)!;
                              t.children = [
                                ...(t.children || []),
                                {
                                  id: uid(),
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
                          const t = m.branches
                            .find((b) => b.id === branchId)!
                            .tasks.find((t) => t.id === task.id)!;
                          t.children = [
                            ...(t.children || []),
                            { id: uid(), title: subtask.trim(), done: false },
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
                        b.tasks = b.tasks.filter((t) => t.id !== task.id);
                      });
                      close();
                    }}
                  >
                    <Trash2 size={16} />
                    Delete task
                  </button>
                )}
                <button className="primary-button" type="submit">
                  {task ? "Save changes" : "Add task"}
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
                    {storageMode === "browser"
                      ? "Browser JSON storage"
                      : "Local JSON storage"}
                  </strong>
                  <p>
                    {storageMode === "browser" ? (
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
                <span className="local-badge">LOCAL</span>
              </div>
              <p className="settings-hint">
                {storageMode === "browser"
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
                the center to move the tree. Double-click a category to edit it.
                Click a task name to add smaller steps. Scroll to zoom. Drag
                empty canvas to pan, or hold Space and drag over a node. Hold
                Shift and drag to select multiple nodes.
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
export default function MindTree() {
  return (
    <ReactFlowProvider>
      <MindTreeApp />
    </ReactFlowProvider>
  );
}
