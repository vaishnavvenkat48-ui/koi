"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

// Only ever return to a page on this site.
function nextPage(): string {
  const next = new URL(new URLSearchParams(window.location.search).get("next") ?? "/discover", window.location.origin);
  return next.origin === window.location.origin ? next.pathname + next.search : "/discover";
}

const FIELD = "mt-2 h-12 w-full rounded-md border bg-ink-900 px-4 text-[16px] outline-none focus:border-koi focus-visible:outline-none";

export function AccountForm({ signUp = false }: { signUp?: boolean }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The free host sleeps when idle: start waking it while the form is filled in.
  useEffect(() => {
    api.health().catch(() => {});
  }, []);

  const other = signUp ? "/login" : "/signup"; // keeps ?next= when switching

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const timer = setTimeout(() => setSlow(true), 3000);
    try {
      await (signUp ? api.signup : api.login)(email, password);
      window.location.assign(nextPage()); // full load, so pages cached while signed out are dropped
    } catch (err) {
      const status = (err as { status?: number }).status ?? 0;
      setError([401, 409, 422, 429].includes(status) ? (err as Error).message : "KOI is not responding. Try again in a minute.");
      setBusy(false);
    } finally {
      clearTimeout(timer);
      setSlow(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-8">
      <label htmlFor="email" className="text-[16px] font-medium">Email</label>
      <input
        id="email"
        type="email"
        autoComplete="email"
        required
        autoFocus
        maxLength={254}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        aria-invalid={!!error}
        aria-describedby="account-message"
        className={`${FIELD} mb-5 ${error ? "border-neg" : "border-ink-600"}`}
      />
      <label htmlFor="password" className="text-[16px] font-medium">Password</label>
      <input
        id="password"
        type="password"
        autoComplete={signUp ? "new-password" : "current-password"}
        required
        minLength={signUp ? 10 : undefined}
        maxLength={200}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        aria-invalid={!!error}
        aria-describedby={signUp ? "password-rule account-message" : "account-message"}
        className={`${FIELD} ${error ? "border-neg" : "border-ink-600"}`}
      />
      {signUp && <p id="password-rule" className="mt-2 text-[14px] text-ink-300">At least 10 characters</p>}
      <p id="account-message" role="status" className={`mt-2 min-h-6 text-[14px] ${error ? "text-neg" : "text-ink-300"}`}>
        {error ?? (slow ? "Waking the server. This can take about a minute." : "")}
      </p>
      <button
        type="submit"
        disabled={busy}
        className="mt-2 h-12 w-full rounded-md bg-koi text-[16px] font-semibold text-ink-950 transition-colors hover:bg-ink-100 active:bg-ink-200 disabled:cursor-wait disabled:opacity-60"
      >
        {signUp ? (busy ? "Creating account…" : "Create account") : busy ? "Signing in…" : "Sign in"}
      </button>
      <p className="mt-5 text-[16px] text-ink-200">
        {signUp ? "Already have an account?" : "New to KOI?"}{" "}
        <a href={other} onClick={(e) => { e.currentTarget.href = other + window.location.search; }}
           className="py-2 text-ink-100 underline underline-offset-4 hover:text-koi">
          {signUp ? "Sign in" : "Create an account"}
        </a>
      </p>
    </form>
  );
}
