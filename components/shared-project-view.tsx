"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ReactFlow, Background, Controls, Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { ChevronDown, ChevronRight, Eye, Leaf, X } from "lucide-react";
import { TreeHandles } from "@/components/tree-handles";
import { createAlignedMapLayout, type LayoutData } from "@/lib/map-layout";
import { type MindMap, type NodeContent, countTasks, percent, findTask } from "@/lib/model";
import "@xyflow/react/dist/style.css";
type ViewData = LayoutData & { toggle: (branch: string, task?: string) => void };
function ViewNode({ data, type }: NodeProps<Node<ViewData>>) {
  const branch = data.branch;
  if (type === "root") return <div className="root-node"><Handle id="left" type="source" position={Position.Left} /><Leaf size={36} /><div><h1>{data.map!.title}</h1><p>Project overview</p></div><Handle id="right" type="source" position={Position.Right} /></div>;
  return <div className={type === "branch" ? "category" : "task-row"} style={{ "--branch-color": branch!.color, borderColor: branch!.color } as React.CSSProperties}>
    <TreeHandles color={branch!.color} />
    {type === "branch" ? <div className="category-info"><strong>{branch!.title}</strong><span>{percent(countTasks(branch!.tasks).done, countTasks(branch!.tasks).total)}% complete</span></div>
      : <>{data.task!.children?.length ? <button className="project-toggle nodrag nopan" aria-label={`${data.task!.collapsed ? "Expand" : "Collapse"} children of ${data.task!.title}`} aria-expanded={!data.task!.collapsed}
          onClick={(event) => { event.stopPropagation(); data.toggle(branch!.id, data.task!.id); }}><ChevronRight size={17} style={{ transform: data.task!.collapsed ? "rotate(0deg)" : "rotate(90deg)" }} /></button>
          : <span className={`shared-task-status ${data.task!.done ? "done" : ""}`}>{data.task!.done ? "✓" : "○"}</span>}<span className="shared-task-title">{data.task!.title}</span></>}
    {type === "branch" && <button className="icon-button collapse nodrag nopan" aria-label={`${branch!.collapsed ? "Expand" : "Collapse"} children of ${branch!.title}`} aria-expanded={!branch!.collapsed}
      onClick={(event) => { event.stopPropagation(); data.toggle(branch!.id); }}><ChevronDown size={18} style={{ transform: branch!.collapsed ? "rotate(-90deg)" : undefined }} /></button>}
  </div>;
}
const nodeTypes = { root: ViewNode, branch: ViewNode, task: ViewNode };
export default function SharedProjectView({ project }: { project: string }) {
  const [map, setMap] = useState<MindMap | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<(NodeContent & { title: string }) | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/shared-map?project=${encodeURIComponent(project)}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => { const data = await response.json(); if (!response.ok) throw Error(data.error); setMap(data); })
      .catch((error) => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [project]);
  useEffect(() => {
    if (!selected) return;
    const opener = document.activeElement as HTMLElement | null;
    const handle = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelected(null);
      if (event.key === "Tab") {
        const items = Array.from(document.querySelectorAll<HTMLElement>('.shared-details button, .shared-details a[href]'));
        if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items.at(-1)?.focus(); }
        else if (!event.shiftKey && document.activeElement === items.at(-1)) { event.preventDefault(); items[0]?.focus(); }
      }
    };
    document.addEventListener("keydown", handle);
    return () => { document.removeEventListener("keydown", handle); opener?.focus(); };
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
    const layout = map ? createAlignedMapLayout(map) : { nodes: [], edges: [] };
    return { ...layout, nodes: layout.nodes.map((node) => ({ ...node, data: { ...node.data, toggle } })) };
  }, [map, toggle]);
  return <div className="shared-project-shell">
    <header className="shared-project-header"><Leaf size={24} /><strong>{map?.title ?? "Shared project"}</strong><span><Eye size={16} />View only</span></header>
    <main className="shared-project-canvas">
      {error ? <p role="alert" className="shared-map-message">{error}</p> : !map ? <p className="shared-map-message">Loading project…</p> :
        <ReactFlow nodes={layout.nodes} edges={layout.edges} nodeTypes={nodeTypes} fitView fitViewOptions={{ padding: 0.18 }}
          nodesDraggable={false} nodesConnectable={false} edgesReconnectable={false} elementsSelectable={false}
          deleteKeyCode={null} minZoom={0.15} maxZoom={1.6} proOptions={{ hideAttribution: true }}
          onNodeClick={(event, node) => { if (!(event.target as Element).closest("button")) setSelected(node.data.task ?? node.data.branch ?? node.data.map ?? null); }}>
          <Background gap={22} /><Controls showInteractive={false} />
        </ReactFlow>}
    </main>
    {selected && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
      <section className="modal node-details-modal shared-details" role="dialog" aria-modal="true" aria-labelledby="shared-node-title">
        <button autoFocus className="modal-close icon-button" title="Close" onClick={() => setSelected(null)}><X size={20} /></button>
        <h2 id="shared-node-title">{selected.title}</h2>
        <p className="shared-node-description">{selected.description || "No description added."}</p>
        <div className="node-attachments">{selected.attachments?.map((file) => {
          const url = `/api/attachments?id=${encodeURIComponent(file.id)}`;
          return <div className="node-attachment" key={file.id}>
            {["image/png", "image/jpeg", "image/gif", "image/webp", "image/avif"].includes(file.type) && <img src={url} alt={file.name} />}
            <a className="node-attachment-caption" href={`${url}&download=1`} download={file.name}>{file.name}</a>
          </div>;
        })}</div>
      </section>
    </div>}
  </div>;
}
