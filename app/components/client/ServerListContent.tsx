"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import axios from "axios";
import { toast } from "sonner";
import {
    BookmarkIcon,
    CheckIcon,
    CopyIcon,
    GridIcon,
    ListIcon,
    SearchIcon,
    ServerStackIcon,
} from "@/app/components/icons/AdminIcons";
import { ServerCard, ServerCardSkeleton } from "@/app/components/client/ServerCard";
import OsIcon from "@/app/components/client/OsIcon";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/app/components/ui/table";
import { EmptyState, InlineErrorPanel } from "@/app/components/ui/primitives";
import { Tabs, TabsList, TabsTrigger } from "@/app/components/ui/tabs";
import { usePolling } from "@/app/hooks/usePolling";
import { ClientDashboardData, ClientServer, formatGib } from "@/lib/clientserver";
import { cn } from "@/app/components/ui/cn";

interface ServerListContentProps {
    initial: ClientDashboardData;
}

type ServerTab = "recent" | "bookmarked";
type ViewMode = "grid" | "table";

const VIEW_MODE_STORAGE_KEY = "cratehost.servers.viewMode";

type PillTone = "ok" | "warn" | "err" | "idle";

const PILL_TONE: Record<PillTone, string> = {
    ok: "ch-pill-ok",
    warn: "ch-pill-warn",
    err: "ch-pill-err",
    idle: "ch-pill-idle",
};

function statusPill(server: ClientServer): { label: string; tone: PillTone } {
    switch (server.status) {
        case "RUNNING":
            return { label: "Active", tone: "ok" };
        case "STOPPED":
        case "OFFLINE":
            return { label: "Stopped", tone: "err" };
        case "SUSPENDED":
            return { label: "Suspended", tone: "idle" };
        case "VERIFYING":
            return { label: "Verifying", tone: "warn" };
        case "UNKNOWN":
            return { label: "Unavailable", tone: "idle" };
        default:
            return { label: "Provisioning", tone: "warn" };
    }
}

function TableIpCopy({ ip }: { ip: string | null | undefined }) {
    const [copied, setCopied] = useState(false);
    if (!ip) return <span className="font-mono text-xs text-subtle-foreground">—</span>;

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(ip);
            setCopied(true);
            toast.success("IP address copied", { description: ip });
            setTimeout(() => setCopied(false), 1500);
        } catch {
            toast.error("Could not copy IP address");
        }
    };

    return (
        <button
            type="button"
            onClick={handleCopy}
            className="ch-readout-chip hover:border-border-strong hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label={`Copy IP ${ip}`}
        >
            <span>{ip}</span>
            {copied ? (
                <CheckIcon size={12} className="shrink-0 text-status-running" aria-hidden="true" />
            ) : (
                <CopyIcon size={12} className="shrink-0 opacity-70" aria-hidden="true" />
            )}
        </button>
    );
}

export default function ServerListContent({ initial }: ServerListContentProps) {
    const [servers, setServers] = useState<ClientServer[]>(initial.servers);
    const [query, setQuery] = useState("");
    const [tab, setTab] = useState<ServerTab>("recent");
    const [viewMode, setViewMode] = useState<ViewMode>("grid");

    useEffect(() => {
        try {
            const stored = window.localStorage.getItem(VIEW_MODE_STORAGE_KEY);
            if (stored === "grid" || stored === "table") {
                setViewMode(stored);
            }
        } catch {
            // ignore storage errors
        }
    }, []);

    const updateViewMode = (mode: ViewMode) => {
        setViewMode(mode);
        try {
            window.localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
        } catch {
            // ignore storage errors
        }
    };

    const { data: polled, error, refresh } = usePolling<ClientDashboardData>(
        async () => {
            const res = await axios.get<ClientDashboardData>("/api/client/stats?fresh=true");
            return res.data;
        },
        6000,
        true,
    );

    const activeServers = polled?.servers ?? servers;

    const toggleBookmark = async (serverId: string, next: boolean) => {
        setServers((prev) =>
            prev.map((s) => (s.id === serverId ? { ...s, bookmarked: next } : s)),
        );
        try {
            await axios.patch(`/api/client/servers/${serverId}/bookmark`, {
                bookmarked: next,
            });
            toast.success(next ? "Server bookmarked" : "Bookmark removed");
        } catch {
            setServers((prev) =>
                prev.map((s) => (s.id === serverId ? { ...s, bookmarked: !next } : s)),
            );
            toast.error("Could not update bookmark");
        }
    };

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        return activeServers.filter((s) => {
            const matchesTab = tab === "recent" || s.bookmarked;
            const matchesQuery =
                !q ||
                s.name.toLowerCase().includes(q) ||
                (s.ip || "").toLowerCase().includes(q) ||
                (s.location || "").toLowerCase().includes(q);
            return matchesTab && matchesQuery;
        });
    }, [activeServers, query, tab]);

    return (
        <div className="space-y-5 pb-12">
            {error && (
                <InlineErrorPanel
                    message="Telemetry feed unavailable. Displaying cached server state."
                    onRetry={() => refresh()}
                />
            )}

            <div className="min-w-0 space-y-5">
                {/* ── Header ── */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-3">
                        <span className="ch-panel-icon shrink-0">
                            <ServerStackIcon size={18} aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                            <h1 className="truncate text-xl font-semibold tracking-tight text-foreground">
                                Servers
                            </h1>
                            <p className="mt-0.5 truncate text-xs text-muted-foreground">
                                Manage your cloud virtual servers, power state, and console access.
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                        <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
                            <SearchIcon
                                size={14}
                                className="absolute top-1/2 left-3 -translate-y-1/2 text-subtle-foreground"
                                aria-hidden="true"
                            />
                            <input
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder="Filter by name, IP, or location..."
                                className="ch-console-tray h-9 w-full rounded-md bg-surface-sunken pr-3 pl-8 text-xs text-foreground outline-none transition-colors placeholder:text-subtle-foreground focus:border-primary focus:ring-2 focus:ring-primary/25"
                                aria-label="Search servers"
                            />
                        </div>

                        <div className="ch-seg shrink-0" role="group" aria-label="View mode">
                            <button
                                type="button"
                                onClick={() => updateViewMode("grid")}
                                className={cn(
                                    "ch-seg-item",
                                    viewMode === "grid" && "bg-surface text-foreground shadow-[inset_0_1px_0_var(--ch-edge),0_1px_2px_rgba(0,0,0,0.35)]",
                                )}
                                aria-label="Grid view"
                                aria-pressed={viewMode === "grid"}
                            >
                                <GridIcon size={14} aria-hidden="true" />
                            </button>
                            <button
                                type="button"
                                onClick={() => updateViewMode("table")}
                                className={cn(
                                    "ch-seg-item",
                                    viewMode === "table" && "bg-surface text-foreground shadow-[inset_0_1px_0_var(--ch-edge),0_1px_2px_rgba(0,0,0,0.35)]",
                                )}
                                aria-label="Table view"
                                aria-pressed={viewMode === "table"}
                            >
                                <ListIcon size={14} aria-hidden="true" />
                            </button>
                        </div>
                    </div>
                </div>

                {/* ── Filter strip ── */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <Tabs value={tab} onValueChange={(v) => setTab(v as ServerTab)}>
                        <TabsList
                            aria-label="Server filter"
                            className="ch-seg h-auto w-auto"
                        >
                            <TabsTrigger
                                value="recent"
                                className="ch-seg-item h-auto flex-none"
                            >
                                Recent
                            </TabsTrigger>
                            <TabsTrigger
                                value="bookmarked"
                                className="ch-seg-item h-auto flex-none"
                            >
                                Bookmarked
                            </TabsTrigger>
                        </TabsList>
                    </Tabs>
                    <span className="ch-readout text-xs text-muted-foreground">
                        {filtered.length} {filtered.length === 1 ? "server" : "servers"}
                    </span>
                </div>

                {/* ── Inventory ── */}
                {filtered.length === 0 ? (
                    <EmptyState
                        icon={
                            tab === "bookmarked" ? (
                                <BookmarkIcon size={20} />
                            ) : (
                                <ServerStackIcon size={20} />
                            )
                        }
                        title={
                            activeServers.length === 0
                                ? "No servers found"
                                : tab === "bookmarked"
                                  ? "No bookmarked servers"
                                  : "No matching servers"
                        }
                        description={
                            activeServers.length === 0
                                ? "There are currently no active VPS instances assigned to your account."
                                : tab === "bookmarked"
                                  ? "Click the bookmark icon on any server card to pin it here."
                                  : "Try adjusting your search query."
                        }
                    />
                ) : viewMode === "grid" ? (
                    <div className="instance-grid">
                        {filtered.map((server) => (
                            <ServerCard
                                key={server.id}
                                server={server}
                                variant="list"
                                onBookmark={toggleBookmark}
                                onActionComplete={() => refresh()}
                            />
                        ))}
                    </div>
                ) : (
                    <div className="ch-panel-depth overflow-hidden rounded-xl">
                        <Table>
                            <TableHeader>
                                <TableRow className="hover:bg-transparent">
                                    <TableHead className="px-2 sm:px-5">Server</TableHead>
                                    <TableHead className="hidden px-2 sm:table-cell sm:px-5">
                                        Status
                                    </TableHead>
                                    <TableHead className="px-2 sm:px-5">IPv4 Address</TableHead>
                                    <TableHead className="hidden px-2 sm:table-cell sm:px-5">
                                        Resources
                                    </TableHead>
                                    <TableHead className="px-2 text-right sm:px-5">Action</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filtered.map((server) => {
                                    const pill = statusPill(server);

                                    return (
                                        <TableRow key={server.id}>
                                            <TableCell className="whitespace-normal px-2 py-3.5 sm:px-5">
                                                <div className="flex items-center gap-3">
                                                    <span className="ch-panel-icon shrink-0">
                                                        <OsIcon os={server.os.icon} size={18} />
                                                    </span>
                                                    <div className="min-w-0">
                                                        <Link
                                                            href={`/client/servers/${server.id}`}
                                                            className="block max-w-[8rem] truncate font-medium text-foreground transition-colors hover:text-primary sm:max-w-none"
                                                        >
                                                            {server.name}
                                                        </Link>
                                                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                                            <span>{server.locationFlag}</span>
                                                            <span className="truncate">{server.location}</span>
                                                        </div>
                                                        {/* Status rides along with the name on a phone */}
                                                        <span
                                                            className={cn(
                                                                "ch-pill mt-1.5 sm:hidden",
                                                                PILL_TONE[pill.tone],
                                                            )}
                                                        >
                                                            {pill.label}
                                                        </span>
                                                    </div>
                                                </div>
                                            </TableCell>
                                            <TableCell className="hidden px-2 py-3.5 sm:table-cell sm:px-5">
                                                <span className={cn("ch-pill", PILL_TONE[pill.tone])}>
                                                    {pill.label}
                                                </span>
                                            </TableCell>
                                            <TableCell className="px-2 py-3.5 sm:px-5">
                                                <TableIpCopy ip={server.ip} />
                                            </TableCell>
                                            <TableCell className="hidden px-2 py-3.5 text-xs tabular-nums text-muted-foreground sm:table-cell sm:px-5">
                                                {server.cpuCores} vCPU ·{" "}
                                                {server.memoryTotalMb > 0
                                                    ? formatGib(server.memoryTotalMb / 1024, 0)
                                                    : "—"}
                                            </TableCell>
                                            <TableCell className="px-2 py-3.5 text-right sm:px-5">
                                                <Link
                                                    href={`/client/servers/${server.id}`}
                                                    className="ch-btn-3d ch-btn-3d-primary ch-btn-3d-sm"
                                                >
                                                    Manage
                                                </Link>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </div>
                )}
            </div>

            {/* Clean Footer */}
            <footer className="pt-4 pb-2 text-center text-xs text-muted-foreground">
                <p>
                    © {new Date().getFullYear()} CrateHost. All rights reserved |{" "}
                    <Link
                        href="/terms"
                        className="transition-colors hover:text-foreground"
                    >
                        Terms of Service
                    </Link>
                </p>
                <p className="mt-1 text-subtle-foreground">Powered by CrateHost</p>
            </footer>
        </div>
    );
}

export const ServerListSkeletonGrid = () => (
    <div className="instance-grid">
        {Array.from({ length: 6 }).map((_, i) => (
            <ServerCardSkeleton key={i} variant="list" />
        ))}
    </div>
);
