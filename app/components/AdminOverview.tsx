"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Mail, RefreshCw, Search, UserPlus } from "lucide-react";
import axios from "axios";
import type { Inventory } from "@/lib/admin-inventory";

const field =
    "w-full rounded-lg border border-border bg-canvas px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-sky-500";
const button =
    "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm font-medium hover:bg-surface-hover disabled:opacity-50";
const primary =
    "flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50";

export default function AdminOverview({ initial, clusters }: { initial: Inventory; clusters: readonly (readonly [string,string,string,string])[] }) {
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
    const user = users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase() && !u.disabled);
    const server = servers.find((s) => s.id === selected);
    const filtered = servers.filter(
        (s) =>
            (filter === "all" || (filter === "free" ? !s.ownerId : s.provider === filter)) &&
            [s.name, s.ip, s.reference, s.ownerId && owners.get(s.ownerId)]
                .join(" ")
                .toLowerCase()
                .includes(search.toLowerCase().trim()),
    );
    const last = Math.max(0, Math.ceil(filtered.length / 12) - 1);
    const current = Math.min(page, last);
    const pending = Boolean(busy);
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
                servers: servers.map((s) => (s.id === server.id ? { ...s, ownerId: user.id } : s)),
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
    return (
        <main className="space-y-6 pb-12 text-foreground">
            <header className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight">Server inventory</h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        {servers.length} registered · {servers.filter((s) => !s.ownerId).length} unassigned ·{" "}
                        {users.length} accounts
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Link className={button} href="/admin/removed-servers">Removed Servers</Link>
                    <button className={button} disabled={pending} onClick={refresh}>
                        <RefreshCw size={15} className={busy === "refresh" ? "animate-spin" : ""} />
                        Refresh
                    </button>
                    <button
                        className={button}
                        disabled={pending}
                        onClick={() => {
                            setCreate(!create);
                            setError("");
                            setMessage("");
                        }}
                    >
                        <UserPlus size={16} />
                        {create ? "Cancel" : "New account"}
                    </button>
                </div>
            </header>
            <div className="grid grid-cols-1 divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                {clusters.map(([id, vm, name, href]) => {
                    const pool = servers.filter((s) => s.provider === id);
                    const assigned = pool.filter((s) => s.ownerId).length;
                    return (
                        <Link key={id} href={"/admin/" + href} className="group p-5 hover:bg-surface-hover">
                            <div className="flex items-center gap-2 text-sm font-semibold">
                                <span className="font-mono text-xs text-muted-foreground">{vm}</span>
                                {name}
                                <ArrowUpRight
                                    className="ml-auto text-muted-foreground group-hover:text-blue-500"
                                    size={16}
                                />
                            </div>
                            <div className="mt-4 flex items-baseline justify-between">
                                <span className="text-2xl font-semibold tabular-nums">{pool.length}</span>
                                <span className="text-xs text-muted-foreground">{assigned} assigned</span>
                            </div>
                            <div className="mt-2 h-1 rounded bg-border">
                                <div
                                    className="h-full rounded bg-blue-500"
                                    style={{ width: (100 * assigned) / Math.max(pool.length, 1) + "%" }}
                                />
                            </div>
                        </Link>
                    );
                })}
            </div>
            <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
                <aside id="assignment" className="space-y-4 xl:col-start-2 xl:row-start-1">
                    <div className="space-y-4 rounded-xl border border-border bg-surface p-5">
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
                                                { id: u.id, name: u.name, email: u.email, disabled: false },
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
                                    Leave the password blank to email a one-hour setup link. Otherwise the
                                    email includes sign-in instructions.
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
                                <div className="rounded-lg bg-surface-sunken p-3 text-sm">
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
                                        className="text-xs font-medium text-blue-500 hover:underline"
                                        onClick={() =>
                                            run("invite", async () => {
                                                await axios.post("/api/admin/users/" + user.id + "/invite");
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
                    <div className="flex items-center justify-between gap-2">
                        <button
                            className={button}
                            disabled={pending}
                            onClick={() =>
                                run("smtp", async () => {
                                    const result = await axios.post("/api/admin/smtp");
                                    setSmtp("SMTP · " + result.data.status);
                                })
                            }
                        >
                            <Mail size={15} />
                            {busy === "smtp" ? "Checking…" : smtp}
                        </button>
                        <Link className="text-xs hover:underline" href="/admin/mail/logs">
                            Mail logs →
                        </Link>
                    </div>
                </aside>
                <section className="min-w-0 overflow-hidden rounded-xl border border-border bg-surface xl:col-start-1 xl:row-start-1">
                    <div className="flex flex-wrap gap-3 p-4">
                        <label className="relative min-w-40 flex-1">
                            <Search size={16} className="absolute left-3 top-3 text-muted-foreground" />
                            <input
                                className={field + " pl-9"}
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
                            className="rounded-lg border border-border bg-canvas px-3 py-2 text-sm"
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
                    <div className="divide-y divide-border border-y border-border">
                        {filtered.slice(current * 12, current * 12 + 12).map((s) => (
                            <button
                                key={s.id}
                                disabled={pending}
                                aria-pressed={s.id === selected}
                                onClick={() => {
                                    setSelected(s.id);
                                    setCreate(false);
                                    setMessage("");
                                    setError("");
                                    document
                                        .getElementById("assignment")
                                        ?.scrollIntoView({ block: "nearest" });
                                }}
                                className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-5 py-4 text-left text-sm hover:bg-surface-hover aria-pressed:bg-blue-500/10 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
                            >
                                <span className="min-w-0">
                                    <span className="block truncate font-medium">{s.name}</span>
                                    <span className="block truncate font-mono text-xs text-muted-foreground">
                                        {clusters.find((c) => c[0] === s.provider)?.[1] || "Manual"} ·{" "}
                                        {s.ip || s.reference}
                                    </span>
                                </span>
                                <span className="col-start-1 row-start-2 truncate text-xs text-muted-foreground sm:col-auto sm:row-auto">
                                    {s.ownerId ? owners.get(s.ownerId) || "Unknown owner" : "Unassigned"}
                                </span>
                                <span className="col-start-2 row-start-1 text-xs font-medium text-blue-500 sm:col-auto sm:row-auto">
                                    {s.id === selected ? <Check size={17} aria-label="Selected" /> : "Select"}
                                </span>
                            </button>
                        ))}
                        {!filtered.length && (
                            <p className="p-8 text-center text-sm text-muted-foreground">
                                {servers.length
                                    ? "No matching servers."
                                    : "Open a cluster to import your first server."}
                            </p>
                        )}
                    </div>
                    <footer className="flex items-center justify-between gap-2 p-4 text-xs text-muted-foreground">
                        <span>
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
