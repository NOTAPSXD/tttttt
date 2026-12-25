"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import axios from "axios";
import type { Inventory } from "@/lib/admin-inventory";
import {
    ArchiveIcon,
    ArrowUpRightIcon,
    ChartBarsIcon,
    CheckIcon,
    LinkIcon,
    MailIcon,
    RefreshIcon,
    SearchIcon,
    ServerStackIcon,
    SlotIcon,
    UserPlusIcon,
    UsersIcon,
} from "@/app/components/icons/AdminIcons";
import { cn } from "@/app/components/ui/cn";

type Tone = "ok" | "warn" | "err" | "idle";

const field =
    "w-full rounded-lg border border-border bg-surface-sunken px-3 py-2 text-sm text-foreground placeholder:text-subtle-foreground focus:outline-none focus:ring-2 focus:ring-primary/40";
const button =
    "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm font-medium transition-colors hover:bg-surface-hover disabled:opacity-50";
const primary =
    "flex w-full items-center justify-center gap-2 rounded-lg border border-transparent bg-primary px-3 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:border-border disabled:bg-surface-sunken disabled:text-subtle-foreground";

const PILL_TONE: Record<Tone, string> = {
    ok: "ch-pill-ok",
    warn: "ch-pill-warn",
    err: "ch-pill-err",
    idle: "ch-pill-idle",
};

function StatusPill({ tone, label }: { tone: Tone; label: string }) {
    return <span className={cn("ch-pill", PILL_TONE[tone])}>{label}</span>;
}

interface PoolStatus {
    tone: Tone;
    label: string;
}

function poolStatus(
    pool: { status: string }[],
): PoolStatus {
    if (!pool.length) return { tone: "idle", label: "No servers" };
    const missing = pool.filter((s) => s.status === "MISSING").length;
    const suspended = pool.filter((s) => s.status === "SUSPENDED").length;
    const running = pool.filter((s) => s.status === "RUNNING").length;
    if (missing) return { tone: "err", label: `${missing} missing` };
    if (suspended) return { tone: "warn", label: `${suspended} suspended` };
    if (running === pool.length) return { tone: "ok", label: "Operational" };
    return { tone: "idle", label: "State unknown" };
}

export default function AdminOverview({
    initial,
    clusters,
}: {
    initial: Inventory;
    clusters: readonly (readonly [string, string, string, string])[];
}) {
    const [data, setData] = useState(initial);
    const [search, setSearch] = useState("");
    const [filter, setFilter] = useState("all");
    const [page, setPage] = useState(0);
    const [selected, setSelected] = useState("");
    const [email, setEmail] = useState("");
    const [notify, setNotify] = useState(true);
    const [create, setCreate] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState("");
    const [smtp, setSmtp] = useState("Check SMTP");
    const { users, servers } = data;
    const owners = useMemo(() => new Map(users.map((u) => [u.id, u.email])), [users]);
    const user = users.find(
        (u) => u.email.toLowerCase() === email.trim().toLowerCase() && !u.disabled,
    );
    const server = servers.find((s) => s.id === selected);
    const filtered = servers.filter(
        (s) =>
            (filter === "all" ||
                (filter === "free" ? !s.ownerId : s.provider === filter)) &&
            [s.name, s.ip, s.reference, s.ownerId && owners.get(s.ownerId)]
                .join(" ")
                .toLowerCase()
                .includes(search.toLowerCase().trim()),
    );
    const last = Math.max(0, Math.ceil(filtered.length / 12) - 1);
    const current = Math.min(page, last);
    const pending = Boolean(busy);

    const assignedCount = servers.filter((s) => s.ownerId).length;
    const unassignedCount = servers.length - assignedCount;
    const activeAccounts = users.filter((u) => !u.disabled).length;
    const pageRows = filtered.slice(current * 12, current * 12 + 12);

    const clusterMeta = (provider: string) =>
        clusters.find((c) => c[0] === provider) ?? null;

    async function run(label: string, fn: () => Promise<void>) {
        if (busy) return;
        setError("");
        setMessage("");
        setBusy(label);
        try {
            await fn();
        } catch (e) {
            setError(
                (axios.isAxiosError(e) && e.response?.data?.error) ||
                    "Request failed. Refresh to check the current state.",
            );
        } finally {
            setBusy("");
        }
    }

    const refresh = () =>
        run("refresh", async () => {
            setData((await axios.get<Inventory>("/api/admin/inventory")).data);
            setMessage("Inventory refreshed.");
        });

    const assign = () =>
        run("assign", async () => {
            if (!server || !user) return;
            if (
                server.ownerId &&
                !window.confirm(
                    "Transfer " +
                        server.name +
                        " from " +
                        (owners.get(server.ownerId) || "the current owner") +
                        " to " +
                        user.email +
                        "? The previous owner will lose panel access.",
                )
            )
                return;
            const result = await axios.post("/api/admin/assign", {
                serverId: server.id,
                userId: user.id,
                expectedOwnerId: server.ownerId,
                notify,
            });
            setData({
                ...data,
                servers: servers.map((s) =>
                    s.id === server.id ? { ...s, ownerId: user.id } : s,
                ),
            });
            setSelected("");
            setMessage(
                server.name +
                    " assigned to " +
                    user.email +
                    "." +
                    (notify && !result.data.emailed && result.data.status !== "unchanged"
                        ? " Notification email failed."
                        : ""),
            );
        });

    const selectServer = (id: string) => {
        setSelected(id);
        setCreate(false);
        setMessage("");
        setError("");
        document.getElementById("assignment")?.scrollIntoView({ block: "nearest" });
    };

    return (
        <main className="space-y-6 pb-12 text-foreground">
            {/* ── Header ─────────────────────────────────────────────── */}
            <header className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                    <h1 className="text-2xl font-semibold tracking-tight">Server inventory</h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        {servers.length} registered · {unassignedCount} unassigned ·{" "}
                        {users.length} accounts
                    </p>
                </div>
                <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
                    <Link
                        className="ch-btn-3d"
                        href="/admin/removed-servers"
                        aria-label="Open removed servers"
                    >
                        <ArchiveIcon size={15} />
                        Removed
                    </Link>
                    <button
                        className="ch-btn-3d"
                        type="button"
                        disabled={pending}
                        onClick={refresh}
                    >
                        <RefreshIcon size={15} className={busy === "refresh" ? "animate-spin" : ""} />
                        Refresh
                    </button>
                    <Link className="ch-btn-3d" href="/admin/analytics" aria-label="Open analytics">
                        <ChartBarsIcon size={15} />
                        Analytics
                    </Link>
                    <button
                        className="ch-btn-3d ch-btn-3d-primary"
                        type="button"
                        onClick={() => {
                            setCreate(!create);
                            setError("");
                            setMessage("");
                        }}
                    >
                        <UserPlusIcon size={15} />
                        {create ? "Cancel" : "New account"}
                    </button>
                </div>
            </header>

            {/* ── KPI row ────────────────────────────────────────────── */}
            <section
                aria-label="Inventory key figures"
                className="grid grid-cols-2 gap-3 lg:grid-cols-4"
            >
                {(
                    [
                        {
                            label: "Total servers",
                            value: servers.length,
                            detail: `across ${clusters.length} clusters`,
                            icon: ServerStackIcon,
                        },
                        {
                            label: "Assigned",
                            value: assignedCount,
                            detail: `${pct(assignedCount, servers.length)} of fleet`,
                            icon: LinkIcon,
                        },
                        {
                            label: "Unassigned",
                            value: unassignedCount,
                            detail: "awaiting an owner",
                            icon: SlotIcon,
                        },
                        {
                            label: "Accounts",
                            value: users.length,
                            detail: `${activeAccounts} active`,
                            icon: UsersIcon,
                        },
                    ] as const
                ).map((kpi) => (
                    <div key={kpi.label} className="ch-kpi p-4">
                        <div className="flex items-start justify-between gap-2">
                            <p className="text-[10.5px] font-semibold uppercase tracking-[0.13em] text-subtle-foreground">
                                {kpi.label}
                            </p>
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-sunken text-primary">
                                <kpi.icon size={16} />
                            </span>
                        </div>
                        <p className="ch-readout mt-2.5 text-3xl font-semibold leading-none text-foreground">
                            {kpi.value}
                        </p>
                        <p className="mt-2 truncate text-xs text-muted-foreground">{kpi.detail}</p>
                    </div>
                ))}
            </section>

            {/* ── Cluster / provider panels ──────────────────────────── */}
            <section
                aria-label="Provider clusters"
                className="grid grid-cols-1 gap-3 sm:grid-cols-3"
            >
                {clusters.map(([id, vm, name, href]) => {
                    const pool = servers.filter((s) => s.provider === id);
                    const assigned = pool.filter((s) => s.ownerId).length;
                    const status = poolStatus(pool);
                    return (
                        <Link
                            key={id}
                            href={"/admin/" + href}
                            className="ch-panel-depth group flex flex-col rounded-xl p-4 transition-colors hover:bg-surface-hover"
                        >
                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                        <span className="ch-readout rounded-sm border border-border bg-surface-sunken px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                                            {vm}
                                        </span>
                                        <span className="truncate text-sm font-semibold">
                                            {name}
                                        </span>
                                    </div>
                                    <div className="mt-2">
                                        <StatusPill tone={status.tone} label={status.label} />
                                    </div>
                                </div>
                                <ArrowUpRightIcon
                                    size={16}
                                    className="shrink-0 text-subtle-foreground transition-colors group-hover:text-primary"
                                />
                            </div>

                            <div className="mt-4 flex items-baseline justify-between gap-2">
                                <span className="ch-readout text-2xl font-semibold leading-none">
                                    {pool.length}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                    {assigned} assigned
                                </span>
                            </div>
                            <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-border">
                                <div
                                    className="h-full rounded-full bg-primary transition-[width] duration-500"
                                    style={{
                                        width: (100 * assigned) / Math.max(pool.length, 1) + "%",
                                    }}
                                />
                            </div>
                        </Link>
                    );
                })}
            </section>

            {/* ── Inventory + assignment ─────────────────────────────── */}
            <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
                <aside
                    id="assignment"
                    className="order-2 space-y-4 xl:order-none xl:col-start-2 xl:row-start-1"
                >
                    <div className="ch-panel-depth space-y-4 rounded-xl p-5">
                        {create ? (
                            <form
                                className="space-y-4"
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    const form = new FormData(e.currentTarget);
                                    void run("create", async () => {
                                        const { data: u } = await axios.post(
                                            "/api/admin/users",
                                            Object.fromEntries(form),
                                        );
                                        setData({
                                            ...data,
                                            users: [
                                                {
                                                    id: u.id,
                                                    name: u.name,
                                                    email: u.email,
                                                    disabled: false,
                                                },
                                                ...users,
                                            ],
                                        });
                                        setEmail(u.email);
                                        setCreate(false);
                                        setMessage(
                                            u.emailed
                                                ? "Account created. Email accepted by SMTP."
                                                : "Account created. Email failed. Check SMTP and resend the setup link.",
                                        );
                                    });
                                }}
                            >
                                <h2 className="font-semibold">New client account</h2>
                                <input
                                    required
                                    name="name"
                                    aria-label="Full name"
                                    placeholder="Full name"
                                    className={field}
                                    maxLength={120}
                                />
                                <input
                                    required
                                    name="email"
                                    type="email"
                                    aria-label="Email address"
                                    placeholder="Email address"
                                    className={field}
                                />
                                <input
                                    name="password"
                                    type="password"
                                    minLength={8}
                                    maxLength={72}
                                    autoComplete="new-password"
                                    aria-label="Optional password"
                                    placeholder="Password (optional)"
                                    className={field}
                                />
                                <p className="text-xs leading-5 text-muted-foreground">
                                    Leave the password blank to email a one-hour setup link. Otherwise
                                    the email includes sign-in instructions.
                                </p>
                                <button disabled={pending} className={primary}>
                                    {busy === "create" ? "Creating…" : "Create account"}
                                </button>
                            </form>
                        ) : (
                            <>
                                <h2 className="font-semibold">
                                    {server?.ownerId ? "Transfer server" : "Assign server"}
                                </h2>
                                <div className="ch-console-tray rounded-lg p-3 text-sm">
                                    {server ? (
                                        <>
                                            <div className="break-all font-medium">{server.name}</div>
                                            <div className="mt-1 break-all text-xs text-muted-foreground">
                                                {server.ownerId
                                                    ? owners.get(server.ownerId) || "Unknown owner"
                                                    : "Unassigned"}
                                            </div>
                                        </>
                                    ) : (
                                        "Select a server from the inventory."
                                    )}
                                </div>
                                <label className="block space-y-2 text-xs font-medium">
                                    Recipient
                                    <input
                                        type="email"
                                        list="accounts"
                                        placeholder="Search by name or email"
                                        className={field}
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                    />
                                </label>
                                <datalist id="accounts">
                                    {users
                                        .filter((u) => !u.disabled)
                                        .map((u) => (
                                            <option key={u.id} value={u.email}>
                                                {u.name}
                                            </option>
                                        ))}
                                </datalist>
                                {email && !user && (
                                    <p className="text-xs text-muted-foreground">
                                        Choose an active account or create one.
                                    </p>
                                )}
                                <label className="flex items-center gap-2 text-sm">
                                    <input
                                        type="checkbox"
                                        checked={notify}
                                        onChange={(e) => setNotify(e.target.checked)}
                                    />
                                    Email assignment details
                                </label>
                                <button
                                    className={primary}
                                    disabled={
                                        pending ||
                                        !server ||
                                        !user ||
                                        server.ownerId === user.id ||
                                        server.status === "MISSING"
                                    }
                                    onClick={assign}
                                >
                                    {busy === "assign"
                                        ? "Saving…"
                                        : server?.ownerId
                                          ? "Review transfer"
                                          : "Assign server"}
                                </button>
                                {user && (
                                    <button
                                        disabled={pending}
                                        className="text-xs font-medium text-primary hover:underline"
                                        onClick={() =>
                                            run("invite", async () => {
                                                await axios.post(
                                                    "/api/admin/users/" + user.id + "/invite",
                                                );
                                                setMessage("Setup email accepted by SMTP.");
                                            })
                                        }
                                    >
                                        Resend setup link
                                    </button>
                                )}
                            </>
                        )}
                        {message && (
                            <p role="status" className="break-words text-sm">
                                {message}
                            </p>
                        )}
                        {error && (
                            <p role="alert" className="text-sm text-red-500">
                                {error}
                            </p>
                        )}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                            className="ch-btn-3d"
                            type="button"
                            disabled={pending}
                            onClick={() =>
                                run("smtp", async () => {
                                    const result = await axios.post("/api/admin/smtp");
                                    setSmtp("SMTP · " + result.data.status);
                                })
                            }
                        >
                            <MailIcon size={15} />
                            {busy === "smtp" ? "Checking…" : smtp}
                        </button>
                        <Link className="text-xs hover:underline" href="/admin/mail/logs">
                            Mail logs →
                        </Link>
                    </div>
                </aside>

                <section className="ch-panel-depth order-1 min-w-0 overflow-hidden rounded-xl xl:order-none xl:col-start-1 xl:row-start-1">
                    {/* Toolbar */}
                    <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center">
                        <label className="relative min-w-0 flex-1">
                            <SearchBox />
                            <input
                                className={cn(field, "pl-9")}
                                aria-label="Search servers"
                                placeholder="Server, IP or owner"
                                value={search}
                                onChange={(e) => {
                                    setSearch(e.target.value);
                                    setPage(0);
                                }}
                            />
                        </label>
                        <select
                            className="rounded-lg border border-border bg-surface-sunken px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                            aria-label="Inventory filter"
                            value={filter}
                            onChange={(e) => {
                                setFilter(e.target.value);
                                setPage(0);
                            }}
                        >
                            <option value="all">All servers</option>
                            <option value="free">Unassigned</option>
                            {clusters.map(([id, name]) => (
                                <option key={id} value={id}>
                                    {name}
                                </option>
                            ))}
                            <option value="manual">Manual</option>
                        </select>
                    </div>

                    {/* Desktop table */}
                    <div className="hidden md:block">
                        <div className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,0.9fr)_132px] items-center gap-3 border-b border-border bg-surface-sunken/60 px-5 py-2.5 text-[10.5px] font-semibold uppercase tracking-[0.13em] text-subtle-foreground">
                            <span>Server</span>
                            <span>Owner</span>
                            <span>Cluster</span>
                            <span className="text-right">Status</span>
                        </div>
                        <div className="divide-y divide-border">
                            {pageRows.map((s) => {
                                const meta = clusterMeta(s.provider);
                                const isSelected = s.id === selected;
                                return (
                                    <button
                                        key={s.id}
                                        type="button"
                                        disabled={pending}
                                        aria-pressed={isSelected}
                                        onClick={() => selectServer(s.id)}
                                        className={cn(
                                            "grid w-full grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,0.9fr)_132px] items-center gap-3 px-5 py-3.5 text-left text-sm transition-colors hover:bg-surface-hover",
                                            isSelected && "ch-row-active",
                                        )}
                                    >
                                        <span className="min-w-0">
                                            <span className="block truncate font-medium text-foreground">
                                                {s.name}
                                            </span>
                                            <span className="ch-readout block truncate text-[11px] text-muted-foreground">
                                                {s.ip || s.reference || "—"}
                                            </span>
                                        </span>
                                        <span className="truncate text-xs text-muted-foreground">
                                            {s.ownerId
                                                ? owners.get(s.ownerId) || "Unknown owner"
                                                : "Unassigned"}
                                        </span>
                                        <span className="flex min-w-0 items-center gap-1.5">
                                            {meta && (
                                                <span className="ch-readout shrink-0 rounded-sm border border-border bg-surface-sunken px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                                                    {meta[1]}
                                                </span>
                                            )}
                                            <span className="truncate text-xs text-muted-foreground">
                                                {meta ? meta[2] : "Manual"}
                                            </span>
                                        </span>
                                        <span className="flex items-center justify-end gap-2">
                                            <StatusPill
                                                tone={s.status === "RUNNING" ? "ok" : s.status === "MISSING" ? "err" : s.status === "SUSPENDED" ? "warn" : "idle"}
                                                label={s.status === "RUNNING" ? "Running" : s.status === "MISSING" ? "Missing" : s.status === "SUSPENDED" ? "Suspended" : s.status || "Unknown"}
                                            />
                                            <span
                                                className={cn(
                                                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border",
                                                    isSelected
                                                        ? "bg-primary text-primary-foreground"
                                                        : "text-subtle-foreground",
                                                )}
                                                aria-hidden="true"
                                            >
                                                {isSelected ? (
                                                    <CheckIcon size={13} />
                                                ) : (
                                                    <span className="h-1.5 w-1.5 rounded-full bg-current" />
                                                )}
                                            </span>
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Mobile cards */}
                    <div className="divide-y divide-border md:hidden">
                        {pageRows.map((s) => {
                            const meta = clusterMeta(s.provider);
                            const isSelected = s.id === selected;
                            return (
                                <button
                                    key={s.id}
                                    type="button"
                                    disabled={pending}
                                    aria-pressed={isSelected}
                                    onClick={() => selectServer(s.id)}
                                    className={cn(
                                        "w-full px-4 py-3.5 text-left transition-colors hover:bg-surface-hover",
                                        isSelected && "ch-row-active",
                                    )}
                                >
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="truncate text-sm font-medium text-foreground">
                                                {s.name}
                                            </p>
                                            <p className="ch-readout mt-0.5 truncate text-[11px] text-muted-foreground">
                                                {s.ip || s.reference || "—"}
                                            </p>
                                        </div>
                                        <StatusPill
                                            tone={
                                                s.status === "RUNNING"
                                                    ? "ok"
                                                    : s.status === "MISSING"
                                                      ? "err"
                                                      : s.status === "SUSPENDED"
                                                        ? "warn"
                                                        : "idle"
                                            }
                                            label={
                                                s.status === "RUNNING"
                                                    ? "Running"
                                                    : s.status === "MISSING"
                                                      ? "Missing"
                                                      : s.status === "SUSPENDED"
                                                        ? "Suspended"
                                                        : s.status || "Unknown"
                                            }
                                        />
                                    </div>
                                    <div className="mt-2.5 flex items-center justify-between gap-3">
                                        <span className="min-w-0 truncate text-xs text-muted-foreground">
                                            {meta ? (
                                                <span className="ch-readout rounded-sm border border-border bg-surface-sunken px-1.5 py-0.5 text-[10px] font-semibold">
                                                    {meta[1]}
                                                </span>
                                            ) : null}{" "}
                                            {s.ownerId
                                                ? owners.get(s.ownerId) || "Unknown owner"
                                                : "Unassigned"}
                                        </span>
                                        <span
                                            className={cn(
                                                "shrink-0 text-xs font-semibold",
                                                isSelected ? "text-primary" : "text-subtle-foreground",
                                            )}
                                        >
                                            {isSelected ? "Selected" : "Select"}
                                        </span>
                                    </div>
                                </button>
                            );
                        })}
                    </div>

                    {!filtered.length && (
                        <p className="p-8 text-center text-sm text-muted-foreground">
                            {servers.length
                                ? "No matching servers."
                                : "Open a cluster to import your first server."}
                        </p>
                    )}

                    <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border p-4 text-xs text-muted-foreground">
                        <span className="ch-readout">
                            {filtered.length} results · {current + 1} / {last + 1}
                        </span>
                        <div className="flex gap-2">
                            <button
                                className={button}
                                disabled={!current}
                                onClick={() => setPage(current - 1)}
                            >
                                Previous
                            </button>
                            <button
                                className={button}
                                disabled={current >= last}
                                onClick={() => setPage(current + 1)}
                            >
                                Next
                            </button>
                        </div>
                    </footer>
                </section>
            </div>
        </main>
    );
}

function pct(part: number, whole: number): string {
    if (!whole) return "0%";
    return Math.round((100 * part) / whole) + "%";
}

/** Magnifier that sits inside the search field. */
function SearchBox() {
    return (
        <span
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-subtle-foreground"
            aria-hidden="true"
        >
            <SearchIcon size={16} />
        </span>
    );
}
