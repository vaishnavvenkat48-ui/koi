"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

// Only ever return to a page on this site.
function nextPage(): string {
  const next = new URL(new URLSearchParams(window.location.search).get("next") ?? "/discover", window.location.origin);
  return next.origin === window.location.origin ? next.pathname + next.search : "/discover";
}

export function LoginForm() {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The free host sleeps when idle: start waking it while the password is typed.
  useEffect(() => {
    api.health().catch(() => {});
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const timer = setTimeout(() => setSlow(true), 3000);
    try {
      await api.login(password);
      window.location.assign(nextPage()); // full load, so pages cached while signed out are dropped
    } catch (err) {
      const status = (err as { status?: number }).status ?? 0;
      setError(status === 401 || status === 429 ? (err as Error).message : "KOI is not responding. Try again in a minute.");
      setBusy(false);
    } finally {
      clearTimeout(timer);
      setSlow(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-8">
      <label htmlFor="password" className="text-[16px] font-medium">Password</label>
      <input
        id="password"
        type="password"
        autoComplete="current-password"
        required
        autoFocus
        maxLength={200}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        aria-invalid={!!error}
        aria-describedby="login-message"
        className={`mt-2 h-12 w-full rounded-md border bg-ink-900 px-4 text-[16px] outline-none focus:border-koi focus-visible:outline-none ${error ? "border-neg" : "border-ink-600"}`}
      />
      <p id="login-message" role="status" className={`mt-2 min-h-6 text-[14px] ${error ? "text-neg" : "text-ink-300"}`}>
        {error ?? (slow ? "Waking the server. This can take about a minute." : "")}
      </p>
      <button
        type="submit"
        disabled={busy}
        className="mt-2 h-12 w-full rounded-md bg-koi text-[16px] font-semibold text-ink-950 transition-colors hover:bg-ink-100 active:bg-ink-200 disabled:cursor-wait disabled:opacity-60"
      >
        {busy ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
