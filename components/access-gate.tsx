"use client";
import { useState } from "react";
import { Sprout, LockKeyhole, Loader2 } from "lucide-react";
import { authClient } from "@/lib/auth/client";
import { SignOut } from "./sign-out";

type Mode = "signin" | "verify" | "reset" | "new-password";
export default function AccessGate() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [mode, setMode] = useState<Mode>("signin");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const switchMode = (next: Mode) => { setMode(next); setError(""); setNotice(""); setPassword(""); setCode(""); };
  const openWorkspace = async () => {
    const response = await fetch("/api/session/access", { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw Error(data.error);
    window.location.replace(data.redirect);
  };
  const titles: Record<Mode, string> = {
    signin: "Sign in to Mind Tree.", verify: "Verify your email.",
    reset: "Reset your password.", "new-password": "Choose a new password.",
  };
  return <main className="access-screen">
    <div className="access-brand"><Sprout size={28} />Mind Tree</div>
    <section className="access-card">
      <div className="modal-symbol"><LockKeyhole size={25} /></div>
      <h1>{titles[mode]}</h1>
      <p>{mode === "verify" || mode === "new-password" ? "Enter the code sent to your email." : "Use the email address granted access to this workspace."}</p>
      <form onSubmit={async (event) => {
        event.preventDefault(); setBusy(true); setError(""); setNotice("");
        try {
          if (mode === "verify") {
            const { error } = await authClient.emailOtp.verifyEmail({ email: email.trim(), otp: code.trim() });
            if (error) throw Error(error.message || "Could not verify the code.");
            // Verification may or may not sign in, depending on the branch setting.
            if (password) {
              const { error } = await authClient.signIn.email({ email: email.trim(), password });
              if (error) throw Error(error.message || "Please sign in again.");
              await openWorkspace();
            } else { switchMode("signin"); setNotice("Email verified. You can now sign in."); }
          } else if (mode === "reset") {
            const { error } = await authClient.emailOtp.requestPasswordReset({ email: email.trim() });
            if (error) throw Error(error.message || "Could not request a reset code.");
            setMode("new-password"); setNotice("If an account exists, a reset code has been sent.");
          } else if (mode === "new-password") {
            const { error } = await authClient.emailOtp.resetPassword({ email: email.trim(), otp: code.trim(), password });
            if (error) throw Error(error.message || "Could not reset your password.");
            switchMode("signin"); setNotice("Password updated. Sign in with your new password.");
          } else {
            const { error } = await authClient.signIn.email({ email: email.trim(), password });
            if (error) {
              if (error.code === "EMAIL_NOT_VERIFIED") { setMode("verify"); setNotice("Check your email for a verification code."); }
              else throw Error(error.message || "Invalid email or password.");
            } else await openWorkspace();
          }
        } catch (error) { setError(error instanceof Error ? error.message : "Could not sign in. Please try again."); }
        finally { setBusy(false); }
      }}>
        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254} disabled={busy} />
        {(mode === "verify" || mode === "new-password") && <>
          <label htmlFor="code">Email code</label>
          <input id="code" name="code" autoComplete="one-time-code" inputMode="numeric" value={code} onChange={(event) => setCode(event.target.value)} required maxLength={12} disabled={busy} />
        </>}
        {(mode === "signin" || mode === "new-password") && <>
          <label htmlFor="password">{mode === "new-password" ? "New password" : "Password"}</label>
          <input id="password" name="password" type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} value={password} onChange={(event) => setPassword(event.target.value)} required minLength={mode === "signin" ? undefined : 8} maxLength={128} disabled={busy} />
        </>}
        {error && <p className="form-error" role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
        <button className="primary-button" disabled={busy}>{busy ? <Loader2 className="spin" size={17} /> : mode === "signin" ? "Sign in" : mode === "verify" ? "Verify email" : mode === "reset" ? "Send reset code" : "Save password"}</button>
      </form>
      <div className="access-actions">
        {mode === "signin" ? <>
          <button type="button" disabled={busy} onClick={() => switchMode("reset")}>Forgot password?</button>
        </> : <button type="button" disabled={busy} onClick={() => switchMode("signin")}>Back to sign in</button>}
        {mode === "verify" && <button type="button" disabled={busy} onClick={async () => {
          setBusy(true); setError("");
          try {
            const { error } = await authClient.emailOtp.sendVerificationOtp({ email: email.trim(), type: "email-verification" });
            if (error) throw Error(error.message || "Could not resend the code.");
            setNotice("A new verification code has been sent.");
          } catch (error) { setError(error instanceof Error ? error.message : "Could not resend the code."); }
          finally { setBusy(false); }
        }}>Resend code</button>}
      </div>
      <SignOut />
    </section>
  </main>;
}
