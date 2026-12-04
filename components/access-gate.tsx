"use client";
import { useState } from "react";
import { Sprout, LockKeyhole, Loader2 } from "lucide-react";
export default function AccessGate() {
  const [username, setUsername] = useState(""),
    [password, setPassword] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <main className="access-screen">
      <div className="access-brand">
        <Sprout size={28} />
        Mind Tree
      </div>
      <section className="access-card">
        <div className="modal-symbol">
          <LockKeyhole size={25} />
        </div>
        <h1>Sign in to Mind Tree.</h1>
        <p>Enter your username and password to open your project.</p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              const response = await fetch("/api/session", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ username, password }),
              });
              const data = await response.json();
              if (!response.ok) throw Error(data.error);
              window.location.assign(data.redirect);
            } catch (e) {
              setError((e as Error).message);
              setBusy(false);
            }
          }}
        >
          <label htmlFor="username">Username</label>
          <input
            id="username"
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            maxLength={256}
          />
          <label htmlFor="password">Password</label>
          <input
            id="password"
            name="password"
            autoComplete="current-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            maxLength={256}
          />
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button className="primary-button" disabled={busy}>
            {busy ? <Loader2 className="spin" size={17} /> : "Sign in"}
          </button>
        </form>
      </section>
    </main>
  );
}
