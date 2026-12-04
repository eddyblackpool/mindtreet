"use client";

import { useEffect, useRef, useState } from "react";
import { Archive, Box, Inbox, MoreHorizontal, Settings, Tag } from "lucide-react";
import { SignOut } from "./sign-out";

type Destination = "Spaces" | "Inbox" | "Tags" | "Archive" | "Settings";

export function HeaderMenu({ onSelect, remaining, hasUnsavedChanges }: {
  onSelect: (destination: Destination) => void;
  remaining: number;
  hasUnsavedChanges: boolean;
}) {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setOpen(false); trigger.current?.focus(); }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return <div className="header-more" ref={container}>
    <button ref={trigger} className="icon-button" aria-label="More options" aria-expanded={open}
      aria-controls="header-options" onClick={() => setOpen(!open)}><MoreHorizontal size={21} /></button>
    {open && <div className="header-options" id="header-options" aria-label="More options">
      {([
        ["Spaces", "All projects", Box], ["Inbox", "Inbox", Inbox],
        ["Tags", "Tags", Tag], ["Archive", "Archive", Archive],
        ["Settings", "Settings", Settings],
      ] as const).map(([destination, label, Icon]) => <button key={destination}
        onClick={() => { onSelect(destination); setOpen(false); trigger.current?.focus(); }}>
        <Icon size={17} /><span>{label}</span>{destination === "Inbox" && <small>{remaining}</small>}
      </button>)}
      <SignOut hasUnsavedChanges={hasUnsavedChanges} />
    </div>}
  </div>;
}
