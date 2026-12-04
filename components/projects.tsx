"use client";
import { useEffect, useRef, useState } from "react";
import { Box, Check, ChevronDown, Plus, ArrowUpRight } from "lucide-react";
type Project = { id: string; title: string; updatedAt: string | null; branches: number };
export function Projects({ mode, activeId, activeTitle, canSwitch, viewAll }: {
  mode: "menu" | "page";
  activeId: string;
  activeTitle?: string;
  canSwitch: boolean;
  viewAll?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState(false);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (mode !== "page" && !open) return;
    const controller = new AbortController();
    setLoading(true); setError("");
    fetch("/api/projects", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw Error(data.error || "Could not load projects.");
        setProjects(data);
      }).catch((error) => { if (!controller.signal.aborted) setError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [mode, open]);
  useEffect(() => {
    if (!open || mode !== "menu") return;
    const outside = (event: MouseEvent) => {
      if (!container.current?.contains(event.target as Node)) { setOpen(false); setAdding(false); }
    };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("mousedown", outside); document.removeEventListener("keydown", escape); };
  }, [open, mode]);
  function navigate(id: string) {
    if (!canSwitch || creating) return;
    const page = window.location.pathname === "/list" ? "/list" : "/map";
    window.location.assign(id === "default" ? page : `${page}?project=${encodeURIComponent(id)}`);
  }
  async function create(event: React.FormEvent) {
    event.preventDefault();
    if (!canSwitch || creating || !title.trim()) return;
    setCreating(true); setError("");
    try {
      const response = await fetch("/api/projects", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title }),
      });
      const project = await response.json();
      if (!response.ok) throw Error(project.error || "Could not create project.");
      const page = window.location.pathname === "/list" ? "/list" : "/map";
      window.location.assign(`${page}?project=${encodeURIComponent(project.id)}`);
    } catch (error) { setError((error as Error).message); setCreating(false); }
  }
  const content = <>
    <div className="projects-heading"><strong>{mode === "menu" ? "Your projects" : "All projects"}</strong>
      <button type="button" className="project-add-button" onClick={() => setAdding(true)}><Plus size={16} />Add project</button>
    </div>
    {!canSwitch && <p className="projects-notice">Finish saving the current project before switching.</p>}
    {adding && <form className="project-create-form" onSubmit={create}>
      <label htmlFor={`project-name-${mode}`}>Project name</label>
      <input id={`project-name-${mode}`} autoFocus maxLength={160} value={title} placeholder="Name your project" onChange={(event) => setTitle(event.target.value)} />
      <div><button type="button" onClick={() => setAdding(false)} disabled={creating}>Cancel</button>
        <button type="submit" className="project-add-button" disabled={!canSwitch || creating || !title.trim()}>{creating ? "Creating…" : "Create project"}</button></div>
    </form>}
    {loading && <p className="projects-notice">Loading projects…</p>}
    {error && <p role="alert" className="form-error">{error}</p>}
    <div className={mode === "menu" ? "project-picker-list" : "project-cards"}>
      {projects.map((project) => <button type="button" key={project.id} className={`project-picker-item ${project.id === activeId ? "current" : ""}`}
        disabled={!canSwitch || creating} onClick={() => navigate(project.id)} aria-current={project.id === activeId ? "page" : undefined}>
        <Box size={20} /><span><strong>{project.title}</strong><small>{project.branches} branches{project.id === activeId ? " · Current project" : ""}</small></span>
        {project.id === activeId ? <Check size={17} /> : <ArrowUpRight size={17} />}
      </button>)}
    </div>
    {mode === "menu" && <button type="button" className="project-view-all" onClick={() => { setOpen(false); viewAll?.(); }}>View all projects<ArrowUpRight size={16} /></button>}
  </>;
  return <div className={mode === "menu" ? "projects-control" : "projects-page"} ref={container}>
    {mode === "menu" ? <>
      <button type="button" className="projects-trigger" aria-label={`Projects: ${activeTitle || "Current project"}`} aria-expanded={open} aria-controls="projects-popover" onClick={() => setOpen(!open)}>
        <Box size={17} />{activeTitle || "Current project"}<ChevronDown size={14} />
      </button>
      {open && <div id="projects-popover" className="projects-popover">{content}</div>}
    </> : content}
  </div>;
}
