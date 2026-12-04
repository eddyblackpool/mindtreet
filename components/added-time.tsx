"use client";

import { useEffect, useState } from "react";

export function AddedTime({ createdAt }: { createdAt?: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  if (!createdAt || now === null) return null;
  const timestamp = Date.parse(createdAt);
  if (!Number.isFinite(timestamp)) return null;
  const seconds = Math.max(0, Math.floor((now - timestamp) / 1000));
  const units = [
    [31_536_000, "year"], [2_592_000, "month"], [604_800, "week"],
    [86_400, "day"], [3600, "hour"], [60, "minute"],
  ] as const;
  const unit = units.find(([size]) => seconds >= size);
  const count = unit ? Math.floor(seconds / unit[0]) : 0;
  const label = unit ? `${count} ${unit[1]}${count === 1 ? "" : "s"} ago` : "just now";
  return <time className="added-time" dateTime={createdAt} title={`Added ${new Date(timestamp).toLocaleString()}`}>Added {label}</time>;
}
