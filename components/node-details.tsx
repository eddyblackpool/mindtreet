"use client";

import { AddedTime } from "@/components/added-time";

import { useEffect, useRef, useState } from "react";
import { Check, Download, Paperclip, Pencil, Plus, Trash2, X } from "lucide-react";
import { CompletedChildren } from "@/components/completed-children";
import type { Task, NodeAttachment, NodeContent } from "@/lib/model";

const previewTypes = new Set(["image/png", "image/jpeg", "image/gif", "image/webp", "image/avif"]);
export function NodeDetails({ node, close, save, addSubtask, subtaskLimit }: {
  node: NodeContent & { title: string; children?: Task[] };
  close: () => void;
  save: (content: NodeContent & { title: string }) => void;
  addSubtask?: (title: string) => void;
  subtaskLimit?: string;
}) {
  const [title, setTitle] = useState(node.title);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(node.title);
  const titleButton = useRef<HTMLButtonElement>(null);
  const [description, setDescription] = useState(node.description ?? "");
  const [attachments, setAttachments] = useState<NodeAttachment[]>(node.attachments ?? []);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [childTitle, setChildTitle] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const modal = useRef<HTMLElement>(null);
  const busy = useRef(false);
  function submitChild() {
    if (!childTitle.trim() || subtaskLimit || !addSubtask) return;
    addSubtask(childTitle.trim());
    setChildTitle("");
  }
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const trap = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const items = Array.from(modal.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([hidden]), textarea, a[href]',
      ) ?? []);
      const first = items[0], last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault(); last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first?.focus();
      }
    };
    document.addEventListener("keydown", trap);
    return () => { document.removeEventListener("keydown", trap); opener?.focus(); };
  }, []);

  async function attach(files: File[]) {
    if (busy.current || !files.length) return;
    if (attachments.length + files.length > 20) {
      setError("You can attach up to 20 files to a node."); return;
    }
    if (files.some((file) => !file.size || file.size > 3_000_000)) {
      setError("Choose non-empty files under 3 MB each."); return;
    }
    busy.current = true;
    setUploading(true);
    setError("");
    try {
      for (const file of files) {
        const body = new FormData();
        body.append("file", file);
        const response = await fetch("/api/attachments", { method: "POST", body });
        const result = await response.json();
        if (!response.ok) throw Error(result.error || "Could not upload this file.");
        setAttachments((current) => [...current, result]);
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not upload this file.");
    } finally {
      busy.current = false;
      setUploading(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !busy.current) {
        const nextTitle = editingTitle ? titleDraft.trim() || title : title;
        save({ title: nextTitle, description, attachments });
      }
    }}>
      <section ref={modal} className="modal node-details-modal" role="dialog" aria-modal="true" aria-labelledby="node-details-title">
        <button type="button" className="modal-close icon-button" title="Close" onClick={close} disabled={uploading}><X size={20} /></button>
        <CompletedChildren children={node.children} />
        <h2 id="node-details-title">
          {editingTitle ? <input
            className="node-title-input"
            aria-label="Node title"
            autoFocus
            maxLength={160}
            value={titleDraft}
            onFocus={(event) => event.target.select()}
            onChange={(event) => setTitleDraft(event.target.value)}
            onBlur={() => {
              if (titleDraft.trim()) setTitle(titleDraft.trim());
              setEditingTitle(false);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                if (event.key === "Enter" && titleDraft.trim()) setTitle(titleDraft.trim());
                setEditingTitle(false);
                requestAnimationFrame(() => titleButton.current?.focus());
              }
            }}
          /> : <button ref={titleButton} type="button" className="node-title-button"
            aria-label={`Edit title: ${title}`}
            title="Click to edit title"
            onClick={() => { setTitleDraft(title); setEditingTitle(true); }}>
            <span>{title}</span><Pencil size={17} aria-hidden="true" />
          </button>}
        </h2>
        <AddedTime createdAt={node.createdAt} />
        <form onSubmit={(event) => {
          event.preventDefault();
          if (busy.current) return;
          if (!title.trim()) { setError("Give this node a title."); return; }
          save({ title: title.trim(), description, attachments });
        }}>
          <label id="node-description-label" htmlFor="node-description">Description</label>
          <div className="node-description-editor"
            onDragOver={(event) => { if (event.dataTransfer.types.includes("Files")) event.preventDefault(); }}
            onDrop={(event) => {
              if (event.dataTransfer.files.length) {
                event.preventDefault(); void attach(Array.from(event.dataTransfer.files));
              }
            }}
            onPaste={(event) => {
              if (event.clipboardData.files.length) {
                event.preventDefault(); void attach(Array.from(event.clipboardData.files));
              }
            }}>
            <textarea id="node-description" maxLength={50_000} value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Write a description… Paste or drop images and documents here." />
            {!!attachments.length && <div className="node-attachments">
              {attachments.map((file) => {
                const url = `/api/attachments?id=${encodeURIComponent(file.id)}`;
                return <div className="node-attachment" key={file.id}>
                  {previewTypes.has(file.type) && <img src={url} alt={file.name} />}
                  <div className="node-attachment-caption">
                    <a href={`${url}&download=1`} download={file.name}><Download size={16} /><span>{file.name}</span></a>
                    <button type="button" className="icon-button" aria-label={`Remove ${file.name}`} disabled={uploading}
                      onClick={() => setAttachments((current) => current.filter((item) => item.id !== file.id))}><Trash2 size={16} /></button>
                  </div>
                </div>;
              })}
            </div>}
            <div className="node-description-toolbar">
              <button type="button" className="secondary-button" disabled={uploading} onClick={() => input.current?.click()}>
                <Paperclip size={16} />{uploading ? "Uploading…" : "Attach files"}
              </button>
              <span>Images and documents · up to 3 MB each</span>
            </div>
            <input ref={input} type="file" multiple hidden onChange={(event) => {
              void attach(Array.from(event.target.files ?? [])); event.target.value = "";
            }} />
          </div>
          {addSubtask && <div className="subtask-section">
            <label htmlFor="child-task-title">Subtasks</label>
            <div className="subtask-add">
              <input id="child-task-title" maxLength={160} placeholder="Name a subtask" value={childTitle} disabled={!!subtaskLimit} onChange={(event) => setChildTitle(event.target.value)} onKeyDown={(event) => {
                if (event.key === "Enter") { event.preventDefault(); submitChild(); }
              }} />
              <button type="button" className="icon-button" title={subtaskLimit || "Add subtask"} aria-label="Add subtask" disabled={!!subtaskLimit || !childTitle.trim()} onClick={submitChild}><Plus size={20} /></button>
            </div>
            {subtaskLimit && <small>{subtaskLimit}</small>}
          </div>}
          {error && <p role="alert" className="form-error">{error}</p>}
          <div className="modal-actions">
            <button type="submit" className="primary-button" disabled={uploading}>Save changes<Check size={17} /></button>
          </div>
        </form>
      </section>
    </div>
  );
}
