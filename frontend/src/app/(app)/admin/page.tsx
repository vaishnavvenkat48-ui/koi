"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge, ErrorBox, Modal, Panel, Skeleton } from "@/components/ui";
import { api, type ApiError, type Json } from "@/lib/api";

const BUTTON = "h-9 rounded border border-ink-600 px-3 text-[13px] text-ink-100 hover:bg-ink-800 disabled:opacity-50";
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "—");

function Unlock() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.adminUnlock(password);
      window.location.reload(); // also brings up the Admin link in the top bar
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <Panel title="Unlock the admin panel" className="max-w-[460px]">
      <form onSubmit={submit}>
        <p id="admin-help" className="text-[14px] text-ink-200">
          Enter the admin password once, and this account stays an admin. It is the value of KOI_PASSWORD in your Render settings.
        </p>
        <label htmlFor="admin-password" className="mt-4 block text-[14px] font-medium">Admin password</label>
        <input id="admin-password" type="password" autoComplete="off" required maxLength={200} value={password}
               onChange={(e) => setPassword(e.target.value)} aria-invalid={!!error} aria-describedby="admin-help admin-error"
               className="mt-2 h-10 w-full rounded border border-ink-600 bg-ink-950 px-3 text-[16px] outline-none focus:border-koi" />
        <p id="admin-error" role="status" className="mt-2 min-h-5 text-[13px] text-neg">{error}</p>
        <button type="submit" className="mt-1 h-10 rounded bg-koi px-5 text-[14px] font-semibold text-ink-950 hover:bg-ink-100">Unlock</button>
      </form>
    </Panel>
  );
}

export default function AdminPage() {
  const [data, setData] = useState<Json | null>(null);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState<{ what: "delete" | "reset"; account: Json } | null>(null);
  const [newPassword, setNewPassword] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api.adminAccounts().then((d) => { setData(d); setError(null); })
      .catch((e: ApiError) => (e.status === 403 ? setLocked(true) : setError(e.message)));
  }, []);
  useEffect(() => { load(); }, [load]);
  const close = useCallback(() => { setAsking(null); setNewPassword(null); }, []);

  async function confirm() {
    if (!asking) return;
    setBusy(true);
    try {
      if (asking.what === "reset") {
        setNewPassword((await api.adminResetPassword(asking.account.id)).password);
      } else {
        await api.adminDelete(asking.account.id);
        close();
        load();
      }
    } catch (e) {
      close();
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (locked) return <Unlock />;
  const accounts: Json[] = data?.accounts ?? [];
  return (
    <div className="space-y-4">
      <h1 className="text-[22px] font-semibold tracking-tight">Admin</h1>
      {error && <ErrorBox message={error} onRetry={load} />}
      {!data && !error && <Skeleton className="h-40" />}
      {data && (
        <Panel title={`${accounts.length} ${accounts.length === 1 ? "account" : "accounts"}`}>
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[820px] text-[13px]">
              <thead className="text-left text-ink-400">
                <tr>
                  <th className="pb-2 font-normal">Email</th>
                  <th className="pb-2 font-normal">Joined</th>
                  <th className="pb-2 font-normal">Last company viewed</th>
                  <th className="pb-2 pr-6 text-right font-normal">Watchlist</th>
                  <th className="pb-2 pr-6 text-right font-normal">Reports</th>
                  <th className="pb-2 font-normal"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((a) => (
                  <tr key={a.id} className="border-t border-ink-700">
                    <td className="max-w-[280px] truncate py-2 pr-4" title={a.email}>{a.email} {!!a.admin && <Badge tone="koi">Admin</Badge>}</td>
                    <td className="py-2 pr-4 text-ink-300">{day(a.created_at)}</td>
                    <td className="py-2 pr-4 text-ink-300">{day(a.last_company_view)}</td>
                    <td className="num py-2 pr-6 text-right">{a.watching}</td>
                    <td className="num py-2 pr-6 text-right">{a.reports}</td>
                    <td className="py-2 text-right">
                      {a.id === data.you ? <span className="text-ink-400">You</span> : (
                        <span className="inline-flex gap-2">
                          <button type="button" className={BUTTON} aria-label={`Reset password for ${a.email}`} onClick={() => setAsking({ what: "reset", account: a })}>Reset password</button>
                          <button type="button" className={`${BUTTON} text-neg`} aria-label={`Delete ${a.email}`} onClick={() => setAsking({ what: "delete", account: a })}>Delete</button>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
      <Modal open={!!asking} onClose={close} title={asking?.what === "delete" ? "Delete this account?" : newPassword ? "New password" : "Reset this password?"}>
        <p className="break-words text-[14px] text-ink-200">
          {asking?.what === "delete" && <>{asking.account.email}, its watchlist and its saved reports will be deleted for good.</>}
          {asking?.what === "reset" && !newPassword && <>{asking.account.email} will be signed out everywhere, and the old password will stop working.</>}
          {newPassword && <>Send this to {asking?.account.email}. KOI will not show it again.</>}
        </p>
        {newPassword && <p className="num mt-3 select-all rounded bg-ink-800 px-3 py-2 text-[16px]">{newPassword}</p>}
        <div className="mt-5 flex gap-2">
          {!newPassword && (
            <button type="button" disabled={busy} onClick={confirm} className={`${BUTTON} ${asking?.what === "delete" ? "text-neg" : ""}`}>
              {asking?.what === "delete" ? "Delete account" : "Reset password"}
            </button>
          )}
          <button type="button" onClick={close} className={BUTTON}>{newPassword ? "Done" : "Cancel"}</button>
        </div>
      </Modal>
    </div>
  );
}