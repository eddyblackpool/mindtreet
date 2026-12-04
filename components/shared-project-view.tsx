"use client";
import { SignOut } from "./sign-out";

import { AddedTime } from "@/components/added-time";
import { useEffect, useState } from "react";
import { Eye, Leaf, X } from "lucide-react";
import { SharedTaskList } from "@/components/shared-task-list";
import { CompletedChildren } from "@/components/completed-children";
import { type MindMap, type NodeContent, type Task } from "@/lib/model";
export default function SharedProjectView({ project }: { project: string }) {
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
  return (
    <div className="shared-project-shell">
      <header className="shared-project-header">
        <Leaf size={24} />
        <strong>{map?.title ?? "Shared project"}</strong>
        <span>
          <Eye size={16} />
          View only
        </span>
        <SignOut />
      </header>
      <main className="shared-project-canvas">
        {error ? (
          <p role="alert" className="shared-map-message">
            {error}
          </p>
        ) : !map ? (
          <p className="shared-map-message">Loading project…</p>
        ) : (
          <SharedTaskList map={map} open={setSelected} />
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
