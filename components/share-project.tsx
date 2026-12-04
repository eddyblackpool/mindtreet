"use client";
import { useEffect, useRef, useState } from "react";
import { Copy, Link2, X } from "lucide-react";
export function ShareProject({ project, title, close, saved }: { project: string; title: string; close: () => void; saved: boolean }) {
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const modal = useRef<HTMLElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const trap = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      if (event.key !== "Tab") return;
      const items = Array.from(modal.current?.querySelectorAll<HTMLElement>('button:not([disabled]), input') ?? []);
      if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items.at(-1)?.focus(); }
      else if (!event.shiftKey && document.activeElement === items.at(-1)) { event.preventDefault(); items[0]?.focus(); }
    };
    document.addEventListener("keydown", trap);
    return () => { document.removeEventListener("keydown", trap); opener?.focus(); };
  }, [close]);
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
    <section ref={modal} className="modal" role="dialog" aria-modal="true" aria-labelledby="share-project-title">
      <button autoFocus className="modal-close icon-button" title="Close" onClick={close}><X size={20} /></button>
      <div className="modal-symbol"><Link2 size={24} /></div>
      <h2 id="share-project-title">Share {title}</h2>
      <p className="modal-description">Anyone with this link can view this project as a read-only list, including its tasks and descriptions. They cannot edit or access other projects. Links expire after 30 days.</p>
      {!saved && <p className="form-error">Wait for this project to finish saving before generating a link.</p>}
      {link && <label>Read-only project link<input aria-label="Read-only project link" readOnly value={link} onFocus={(event) => event.target.select()} /></label>}
      <p role="status">{message}</p>
      <div className="modal-actions">
        {!link ? <button className="primary-button" disabled={busy || !saved} onClick={async () => {
          setBusy(true); setMessage("");
          try {
            const response = await fetch(`/api/share-link?project=${encodeURIComponent(project)}`, { cache: "no-store" });
            const data = await response.json();
            if (!response.ok) throw Error(data.error);
            setLink(new URL(data.path, window.location.origin).href);
          } catch (error) { setMessage((error as Error).message); }
          finally { setBusy(false); }
        }}>{busy ? "Generating…" : "Generate link"}<Link2 size={16} /></button>
        : <button className="primary-button" onClick={async () => {
          try { await navigator.clipboard.writeText(link); setMessage("Link copied. Ready to share."); }
          catch { setMessage("Select the link above and copy it."); }
        }}><Copy size={16} />Copy link</button>}
      </div>
    </section>
  </div>;
}
