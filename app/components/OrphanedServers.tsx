"use client";

import { useState, useEffect, useCallback } from "react";
import { Archive, RefreshCw, RotateCcw, Trash2 } from "lucide-react";
import axios from "axios";

interface Entry {
    id: string;
    provider: string;
    ref: string;
    name: string;
    ip: string | null;
    owner: string | null;
    lastSeen: string | null;
    missingSince: string;
    archived: string | null;
    confirmed: string | null;
    checks: number;
    review: boolean;
}
type Action = "recheck" | "restore" | "delete";
const names: Record<string, string> = { provider_a: "VM1", provider_b: "VM2", provider_c: "VM3" };
const date = (value: string | null) =>
    value
        ? new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
        : "Unknown";
const button =
    "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3 text-xs font-medium transition hover:bg-surface-hover disabled:opacity-40";
const labels: Record<string, string> = {
    absent: "Still missing",
    verified: "Identity verified. Ready to restore.",
    review: "Identity requires review",
    restore: "Restored",
    purge: "Local record deleted",
    unavailable: "Check unavailable",
    blocked: "Blocked by identity or removal checks",
    changed: "Record changed. Refresh and retry.",
    not_found: "Already removed or restored",
    present: "Available",
};
const route = "/api/admin/server/orphans";

export default function OrphanedServers() {
    const [rows, setRows] = useState<Entry[] | null>(null);
    const [selected, setSelected] = useState<string[]>([]);
    const [search, setSearch] = useState("");
    const [filter, setFilter] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [results, setResults] = useState<Record<string, string>>({});
    const [summary, setSummary] = useState("");
    const [last, setLast] = useState<string | null>(null);
    const [issues, setIssues] = useState(0);
    const refresh = useCallback(async () => {
        try {
            const { data } = await axios.get(route);
            setRows(data.orphans);
            setLast(data.lastRun);
            setIssues(data.issues);
            setError("");
            setSelected([]);
        } catch {
            setError("Unable to load the archive. Try refreshing.");
        }
    }, []);
    useEffect(() => {
        void refresh();
    }, [refresh]);
    const shown = (rows || []).filter(
        (r) =>
            (!filter || r.provider === filter) &&
            [r.name, r.ip, r.ref, r.owner].join(" ").toLowerCase().includes(search.trim().toLowerCase()),
    );
    const canDelete = (r: Entry) => Boolean(r.confirmed && !r.review);
    async function act(action: Action, ids: string[]) {
        if (busy || !ids.length) return;
        if (
            action === "delete" &&
            window.prompt(
                "Permanently delete " +
                    ids.length +
                    " local server record(s) and related panel data? This cannot be undone. Type DELETE to confirm.",
            ) !== "DELETE"
        )
            return;
        if (
            action === "restore" &&
            !window.confirm("Verify this instance and return access to its previous owner?")
        )
            return;
        setBusy(true);
        setSummary("");
        setError("");
        try {
            const { data } = await axios.request({
                url: route,
                method: action === "delete" ? "DELETE" : "POST",
                data: { action, ids, confirm: action === "delete" ? "DELETE" : undefined },
            });
            const info: Record<string, string> = {};
            for (const item of data.results) info[item.id] = labels[item.result] || "No change";
            setResults(info);
            const changed = data.results.filter((r: { result: string }) =>
                ["restore", "purge"].includes(r.result),
            ).length;
            setSummary(
                action === "recheck"
                    ? "Check complete. See the result below."
                    : changed + " of " + ids.length + " records updated.",
            );
            await refresh();
        } catch (e) {
            setError(
                (axios.isAxiosError(e) && e.response?.data?.error) ||
                    "Could not finish. Refresh to confirm the current status.",
            );
        } finally {
            setBusy(false);
        }
    }
    return (
        <section className="space-y-5">
            <header className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="flex items-center gap-3 text-2xl font-semibold tracking-tight">
                        <Archive size={22} />
                        Removed Servers
                    </h1>
                    <p className="mt-2 text-sm text-muted-foreground">
                        Checked every 10 minutes · Last sync {date(last)}
                        {issues > 0 ? " · " + issues + " sync issues" : ""}
                    </p>
                </div>
                <button
                    disabled={busy}
                    className={button}
                    onClick={() => {
                        setResults({});
                        setSummary("");
                        void refresh();
                    }}
                >
                    <RefreshCw size={14} />
                    Refresh
                </button>
            </header>
            <p className="max-w-3xl text-sm leading-6 text-muted-foreground">
                Three confirmed misses hide a server from its owner. Archived records are kept for 30 days and
                checked again before cleanup. Identity conflicts stay here for review. Deleting a record only
                affects this panel.
            </p>
            <div className="flex flex-wrap items-center gap-3">
                <input
                    type="search"
                    aria-label="Search archive"
                    placeholder="Search server, IP or owner"
                    value={search}
                    onChange={(e) => {
                        setSearch(e.target.value);
                        setSelected([]);
                    }}
                    className="h-10 min-w-48 flex-1 rounded-lg border border-border bg-surface px-3 text-sm"
                />
                <select
                    aria-label="Cluster"
                    value={filter}
                    onChange={(e) => {
                        setFilter(e.target.value);
                        setSelected([]);
                    }}
                    className={button}
                >
                    <option value="">All clusters</option>
                    {Object.entries(names).map(([k, v]) => (
                        <option key={k} value={k}>
                            {v}
                        </option>
                    ))}
                </select>
                <button
                    className={button + " text-red-500"}
                    disabled={busy || !selected.length}
                    onClick={() => act("delete", selected)}
                >
                    <Trash2 size={14} />
                    Delete selected ({selected.length})
                </button>
            </div>
            <div aria-live="polite" className="text-sm">
                {busy ? "Checking the provider…" : summary}
                {error && <span className="text-red-500"> {error}</span>}
            </div>
            <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
                {!shown.length && (
                    <p className="p-10 text-center text-sm text-muted-foreground">
                        {!rows ? "Loading records…" : "No matching removed servers."}
                    </p>
                )}
                {shown.map((r) => (
                    <article
                        key={r.id}
                        className="grid items-center gap-4 p-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
                    >
                        <div className="flex min-w-0 items-start gap-3">
                            <input
                                type="checkbox"
                                className="mt-1"
                                aria-label={"Select " + r.name}
                                disabled={
                                    busy ||
                                    !canDelete(r) ||
                                    (!selected.includes(r.id) && selected.length >= 50)
                                }
                                checked={selected.includes(r.id)}
                                onChange={(e) =>
                                    setSelected(
                                        e.target.checked
                                            ? [...selected, r.id]
                                            : selected.filter((id) => id !== r.id),
                                    )
                                }
                            />
                            <div className="min-w-0 space-y-1">
                                <h2 className="truncate text-sm font-semibold">{r.name}</h2>
                                <div className="font-mono text-xs text-muted-foreground">
                                    {names[r.provider]} #{r.ref} · {r.ip || "No IP"}
                                </div>
                                <div className="truncate text-xs text-muted-foreground">
                                    {r.owner || "Unassigned"}
                                </div>
                            </div>
                        </div>
                        <div className="space-y-1 text-xs text-muted-foreground">
                            <strong className="text-foreground">
                                {r.review
                                    ? "Identity review"
                                    : r.confirmed
                                      ? "Archived"
                                      : r.archived
                                        ? "Awaiting confirmation"
                                        : "Verifying"}{" "}
                                · {r.checks}/3
                            </strong>
                            <p>Last seen {date(r.lastSeen)}</p>
                            <p>Missing since {date(r.missingSince)}</p>
                            {r.confirmed && (
                                <p>
                                    Cleanup eligible{" "}
                                    {date(new Date(Date.parse(r.confirmed) + 30 * 86400000).toISOString())}
                                </p>
                            )}
                        </div>
                        <div className="space-y-2">
                            <div className="flex flex-wrap gap-2">
                                <button
                                    className={button}
                                    disabled={busy}
                                    onClick={() => act("recheck", [r.id])}
                                >
                                    <RefreshCw size={13} />
                                    Recheck
                                </button>
                                <button
                                    className={button}
                                    disabled={busy || !r.archived}
                                    onClick={() => act("restore", [r.id])}
                                >
                                    <RotateCcw size={13} />
                                    Restore
                                </button>
                                <button
                                    className={button + " text-red-500"}
                                    disabled={busy || !canDelete(r)}
                                    onClick={() => act("delete", [r.id])}
                                >
                                    Delete
                                </button>
                            </div>
                            {results[r.id] && (
                                <p className="text-xs text-muted-foreground">{results[r.id]}</p>
                            )}
                        </div>
                    </article>
                ))}
            </div>
        </section>
    );
}
