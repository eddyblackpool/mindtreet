"use client";

import { useState } from "react";
import { LogOut } from "lucide-react";

export function SignOut({ hasUnsavedChanges = false }: { hasUnsavedChanges?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return <>
    <button className="sign-out-button" disabled={busy} onClick={async () => {
      if (hasUnsavedChanges && !window.confirm("Some changes have not been saved. Sign out and leave these changes behind?")) return;
      setBusy(true);
      setError("");
      try {
        const response = await fetch("/api/session", { method: "DELETE" });
        if (!response.ok) throw Error("Could not sign out. Please try again.");
        window.location.replace("/");
      } catch {
        setError("Could not sign out. Please try again.");
        setBusy(false);
      }
    }}><LogOut size={17} /><span>{busy ? "Signing out…" : "Sign out"}</span></button>
    {error && <p className="form-error" role="alert">{error}</p>}
  </>;
}
