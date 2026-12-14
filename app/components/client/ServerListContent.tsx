"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import axios from "axios";
import { toast } from "sonner";
import {
    Server as ServerIcon,
    Search,
    LayoutGrid,
    List,
    Copy,
    Check,
    Bookmark,
} from "lucide-react";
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
import { usePolling } from "@/app/hooks/usePolling";
import { ClientDashboardData, ClientServer, formatGib } from "@/lib/clientserver";
import { cn } from "@/app/components/ui/cn";

interface ServerListContentProps {
    initial: ClientDashboardData;
}

type ServerTab = "recent" | "bookmarked";
type ViewMode = "grid" | "table";

const VIEW_MODE_STORAGE_KEY = "cratehost.servers.viewMode";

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
            className="inline-flex items-center gap-1.5 rounded border border-border bg-surface-sunken px-2 py-1 font-mono text-xs tabular-nums text-foreground transition-colors hover:border-border-strong hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label={`Copy IP ${ip}`}
        >
            <span>{ip}</span>
            {copied ? (
                <Check className="h-3 w-3 text-emerald-500" aria-hidden="true" />
            ) : (
                <Copy className="h-3 w-3 text-subtle-foreground" aria-hidden="true" />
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
            const res = await axios.get<ClientDashboardData>("/api/client/stats");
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

            {/* Dokploy Outer/Inner Framing */}
            <div className="rounded-xl border border-border bg-sidebar p-1.5 sm:p-2.5">
                <div className="space-y-5 rounded-xl bg-background p-4 shadow-sm sm:p-5">
                    {/* Header */}
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <h1 className="text-xl font-semibold tracking-tight text-foreground">
                                Servers
                            </h1>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                                Manage your cloud virtual servers, power state, and console access.
                            </p>
                        </div>

                        <div className="flex items-center gap-2.5">
                            <div className="relative w-full sm:w-64">
                                <Search
                                    className="absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-subtle-foreground"
                                    aria-hidden="true"
                                />
                                <input
                                    value={query}
                                    onChange={(e) => setQuery(e.target.value)}
                                    placeholder="Filter by name, IP, or location..."
                                    className="h-9 w-full rounded-md border border-border bg-surface-sunken pr-3 pl-8 text-xs text-foreground outline-none transition-colors placeholder:text-subtle-foreground focus:border-[#1558a6] focus:ring-2 focus:ring-[#1558a6]/25"
                                    aria-label="Search servers"
                                />
                            </div>

                            <div className="inline-flex items-center rounded-md border border-border bg-surface-sunken p-0.5">
                                <button
                                    type="button"
                                    onClick={() => updateViewMode("grid")}
                                    className={cn(
                                        "rounded p-1.5 transition-colors",
                                        viewMode === "grid"
                                            ? "bg-[#1558a6] text-white"
                                            : "text-muted-foreground hover:text-foreground",
                                    )}
                                    aria-label="Grid view"
                                    aria-pressed={viewMode === "grid"}
                                >
                                    <LayoutGrid className="h-3.5 w-3.5" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => updateViewMode("table")}
                                    className={cn(
                                        "rounded p-1.5 transition-colors",
                                        viewMode === "table"
                                            ? "bg-[#1558a6] text-white"
                                            : "text-muted-foreground hover:text-foreground",
                                    )}
                                    aria-label="Table view"
                                    aria-pressed={viewMode === "table"}
                                >
                                    <List className="h-3.5 w-3.5" />
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Full-width 2-col Segmented Tabs */}
                    <div
                        className="grid grid-cols-2 overflow-hidden rounded-md border border-border bg-surface-sunken"
                        role="tablist"
                        aria-label="Server filter"
                    >
                        <button
                            type="button"
                            role="tab"
                            aria-selected={tab === "recent"}
                            onClick={() => setTab("recent")}
                            className={cn(
                                "py-2.5 text-center text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                                tab === "recent"
                                    ? "bg-[#1558a6] text-white"
                                    : "text-foreground hover:bg-surface-hover",
                            )}
                        >
                            Recent
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={tab === "bookmarked"}
                            onClick={() => setTab("bookmarked")}
                            className={cn(
                                "border-l border-border py-2.5 text-center text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                                tab === "bookmarked"
                                    ? "bg-[#1558a6] text-white"
                                    : "text-foreground hover:bg-surface-hover",
                            )}
                        >
                            Bookmarked
                        </button>
                    </div>

                    {/* Server Display */}
                    {filtered.length === 0 ? (
                        <EmptyState
                            icon={
                                tab === "bookmarked" ? (
                                    <Bookmark className="h-5 w-5" />
                                ) : (
                                    <ServerIcon className="h-5 w-5" />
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
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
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
                        <div className="overflow-hidden rounded-xl border border-border bg-card">
                            <Table>
                                <TableHeader>
                                    <TableRow className="hover:bg-transparent">
                                        <TableHead className="px-5">Server</TableHead>
                                        <TableHead className="px-5">Status</TableHead>
                                        <TableHead className="px-5">IPv4 Address</TableHead>
                                        <TableHead className="px-5">Resources</TableHead>
                                        <TableHead className="px-5 text-right">Action</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filtered.map((server) => {
                                        const statusLabel =
                                            server.status === "RUNNING"
                                                ? "ACTIVE"
                                                : server.status === "STOPPED" || server.status === "OFFLINE"
                                                  ? "STOPPED"
                                                  : server.status === "SUSPENDED"
                                                    ? "SUSPENDED"
                                                    : "PROVISIONING";

                                        const statusClasses =
                                            server.status === "RUNNING"
                                                ? "bg-emerald-500/10 text-emerald-600 dark:bg-[#0a292a] dark:text-[#14b8a6]"
                                                : server.status === "STOPPED" || server.status === "OFFLINE"
                                                  ? "bg-red-500/10 text-red-600 dark:bg-[#2b1215] dark:text-[#f87171]"
                                                  : server.status === "SUSPENDED"
                                                    ? "bg-surface-sunken text-muted-foreground"
                                                    : "bg-amber-500/10 text-amber-600 dark:bg-[#2d1e0f] dark:text-[#d97706]";

                                        return (
                                            <TableRow key={server.id}>
                                                <TableCell className="px-5 py-3.5">
                                                    <div className="flex items-center gap-3">
                                                        <OsIcon os={server.os.icon} size={24} />
                                                        <div className="min-w-0">
                                                            <Link
                                                                href={`/client/servers/${server.id}`}
                                                                className="block truncate font-medium text-foreground transition-colors hover:text-primary"
                                                            >
                                                                {server.name}
                                                            </Link>
                                                            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                                                <span>{server.locationFlag}</span>
                                                                <span>{server.location}</span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </TableCell>
                                                <TableCell className="px-5 py-3.5">
                                                    <span
                                                        className={cn(
                                                            "inline-flex rounded px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider",
                                                            statusClasses,
                                                        )}
                                                    >
                                                        {statusLabel}
                                                    </span>
                                                </TableCell>
                                                <TableCell className="px-5 py-3.5">
                                                    <TableIpCopy ip={server.ip} />
                                                </TableCell>
                                                <TableCell className="px-5 py-3.5 text-xs tabular-nums text-muted-foreground">
                                                    {server.cpuCores} vCPU ·{" "}
                                                    {server.memoryTotalMb > 0
                                                        ? formatGib(server.memoryTotalMb / 1024, 0)
                                                        : "—"}
                                                </TableCell>
                                                <TableCell className="px-5 py-3.5 text-right">
                                                    <Link
                                                        href={`/client/servers/${server.id}`}
                                                        className="inline-flex items-center justify-center rounded-md bg-[#1558a6] px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#1d63b8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
            <ServerCardSkeleton key={i} variant="list" />
        ))}
    </div>
);
