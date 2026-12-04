"use client";

import { AddedTime } from "@/components/added-time";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ReactFlow,
  PanOnScrollMode,
  Background,
  Controls,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import { Check, ChevronDown, ChevronRight, Eye, Leaf, List, Network, X } from "lucide-react";
import { SharedTaskList } from "@/components/shared-task-list";
import { CompletedChildren } from "@/components/completed-children";
import { TreeHandles } from "@/components/tree-handles";
import { createSharedMapLayout, type LayoutData } from "@/lib/map-layout";
import {
  type MindMap,
  type NodeContent,
  type Task,
  countTasks,
  percent,
  findTask,
  taskStatus,
  taskStatuses,
} from "@/lib/model";
import "@xyflow/react/dist/style.css";
type ViewData = LayoutData & {
  toggle: (branch: string, task?: string) => void;
};
function ViewNode({ data, type }: NodeProps<Node<ViewData>>) {
  const branch = data.branch;
  const stats = data.task ? countTasks([data.task]) : null;
  const done = !!stats && stats.total > 0 && stats.done === stats.total;
  if (type === "root")
    return (
      <div className="root-node">
        <TreeHandles color="#a480e9" />
        <Leaf size={36} />
        <div>
          <h1>{data.map!.title}</h1>
          <p>Project overview</p>
        </div>
        </div>
    );
  return (
    <div
      className={type === "branch" ? "category" : "task-row"}
      style={
        {
          "--branch-color": branch!.color,
          borderColor: branch!.color,
        } as React.CSSProperties
      }
    >
      <TreeHandles color={branch!.color} />
      {type === "branch" ? (
        <div className="category-info">
          <strong>{branch!.title}</strong>
          <span>
            {percent(
              countTasks(branch!.tasks).done,
              countTasks(branch!.tasks).total,
            )}
            % complete
          </span>
        </div>
      ) : (
        <>
          <span className={`shared-task-status ${done ? "done" : ""}`}
            role="img" aria-label={taskStatuses[taskStatus(data.task!)]}>
            {done && <Check size={15} strokeWidth={3} />}
          </span>
          <span className="shared-task-title">{data.task!.title}</span>
          <span className={`issue-state ${done ? "complete" : ""}`}>{taskStatuses[taskStatus(data.task!)]}</span>
          {!!data.task!.children?.length && (
            <span className={`shared-child-count ${done ? "done" : ""}`}>
              {data.task!.children.length} {data.task!.children.length === 1 ? "child" : "children"}
            </span>
          )}
        </>
      )}
      {type === "branch" && (
        <button
          className="icon-button collapse nodrag nopan"
          aria-label={`${branch!.collapsed ? "Expand" : "Collapse"} children of ${branch!.title}`}
          aria-expanded={!branch!.collapsed}
          onClick={(event) => {
            event.stopPropagation();
            data.toggle(branch!.id);
          }}
        >
          <ChevronDown
            size={18}
            style={{
              transform: branch!.collapsed ? "rotate(-90deg)" : undefined,
            }}
          />
        </button>
      )}
    </div>
  );
}
const nodeTypes = { root: ViewNode, branch: ViewNode, task: ViewNode };
export default function SharedProjectView({ project, view = "map" }: { project: string; view?: "map" | "list" }) {
  const [map, setMap] = useState<MindMap | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<
    (NodeContent & { title: string; children?: Task[] }) | null
  >(null);
  useEffect(() => {
    const controller = new AbortController();
    let loading = false;
    const refresh = async () => {
      if (loading || controller.signal.aborted) return;
      loading = true;
      try {
        const response = await fetch(`/api/shared-map?project=${encodeURIComponent(project)}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const data: MindMap & { error?: string } = await response.json();
        if (!response.ok) throw Error(data.error);
        setMap((current) => {
          // Keep the viewer's expanded/collapsed branches while refreshing content.
          for (const branch of data.branches) {
            branch.collapsed = current?.branches.find((item) => item.id === branch.id)?.collapsed ?? false;
          }
          return data;
        });
        setError("");
      } catch (error) {
        if (!controller.signal.aborted)
          setError(error instanceof Error ? error.message : "Could not load project.");
      } finally {
        loading = false;
      }
    };
    void refresh();
    const interval = window.setInterval(() => void refresh(), 5000);
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [project]);
  useEffect(() => {
    if (!selected) return;
    const opener = document.activeElement as HTMLElement | null;
    const handle = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelected(null);
      if (event.key === "Tab") {
        const items = Array.from(
          document.querySelectorAll<HTMLElement>(
            ".shared-details button, .shared-details a[href]",
          ),
        );
        if (event.shiftKey && document.activeElement === items[0]) {
          event.preventDefault();
          items.at(-1)?.focus();
        } else if (!event.shiftKey && document.activeElement === items.at(-1)) {
          event.preventDefault();
          items[0]?.focus();
        }
      }
    };
    document.addEventListener("keydown", handle);
    return () => {
      document.removeEventListener("keydown", handle);
      opener?.focus();
    };
  }, [selected]);
  const toggle = useCallback((branchId: string, taskId?: string) => {
    setMap((current) => {
      if (!current) return current;
      const next = structuredClone(current);
      const branch = next.branches.find((item) => item.id === branchId);
      const target = taskId ? findTask(branch?.tasks ?? [], taskId) : branch;
      if (target) target.collapsed = !target.collapsed;
      return next;
    });
  }, []);
  const layout = useMemo(() => {
    const layout = map ? createSharedMapLayout(map) : { nodes: [], edges: [] };
    return {
      ...layout,
      nodes: layout.nodes.map((node) => ({
        ...node,
        data: { ...node.data, toggle },
      })),
    };
  }, [map, toggle]);
  return (
    <div className="shared-project-shell">
      <header className="shared-project-header">
        <Leaf size={24} />
        <strong>{map?.title ?? "Shared project"}</strong>
        <nav className="shared-view-nav" aria-label="Shared project views">
          {(["map", "list"] as const).map((option) => <a
            key={option}
            href={`/view?project=${encodeURIComponent(project)}&view=${option}`}
            className={`top-nav-item project-view-tab ${view === option ? "active" : ""}`}
            aria-current={view === option ? "page" : undefined}
          >{option === "map" ? <Network size={16} /> : <List size={16} />}<span>{option === "map" ? "Map" : "List"}</span></a>)}
        </nav>
        <span>
          <Eye size={16} />
          View only
        </span>
      </header>
      <main className="shared-project-canvas">
        {error ? (
          <p role="alert" className="shared-map-message">
            {error}
          </p>
        ) : !map ? (
          <p className="shared-map-message">Loading project…</p>
        ) : view === "list" ? (
          <SharedTaskList map={map} open={setSelected} />
        ) : (
          <ReactFlow
            nodes={layout.nodes}
            edges={layout.edges}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={{ padding: 0.18 }}
            panOnScroll
            panOnScrollMode={PanOnScrollMode.Free}
            panOnScrollSpeed={1}
            zoomOnScroll={false}
            zoomOnPinch
            nodesDraggable={false}
            nodesConnectable={false}
            edgesReconnectable={false}
            elementsSelectable={false}
            deleteKeyCode={null}
            minZoom={0.15}
            maxZoom={1.6}
            proOptions={{ hideAttribution: true }}
            onNodeClick={(event, node) => {
              if (!(event.target as Element).closest("button"))
                setSelected(
                  node.data.task ?? node.data.branch ?? node.data.map ?? null,
                );
            }}
          >
            <Background gap={22} />
            <Controls showInteractive={false} />
          </ReactFlow>
        )}
      </main>
      {selected && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelected(null);
          }}
        >
          <section
            className="modal node-details-modal shared-details"
            role="dialog"
            aria-modal="true"
            aria-labelledby="shared-node-title"
          >
            <button
              autoFocus
              className="modal-close icon-button"
              title="Close"
              onClick={() => setSelected(null)}
            >
              <X size={20} />
            </button>
            <h2 id="shared-node-title">{selected.title}</h2>
            <CompletedChildren children={selected.children} />
            <AddedTime createdAt={selected.createdAt} />
            <p className="shared-node-description">
              {selected.description || "No description added."}
            </p>
            <div className="node-attachments">
              {selected.attachments?.map((file) => {
                const url = `/api/attachments?id=${encodeURIComponent(file.id)}`;
                return (
                  <div className="node-attachment" key={file.id}>
                    {[
                      "image/png",
                      "image/jpeg",
                      "image/gif",
                      "image/webp",
                      "image/avif",
                    ].includes(file.type) && <img src={url} alt={file.name} />}
                    <a
                      className="node-attachment-caption"
                      href={`${url}&download=1`}
                      download={file.name}
                    >
                      {file.name}
                    </a>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
