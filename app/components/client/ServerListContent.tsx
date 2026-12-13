"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import axios from "axios";
import { toast } from "sonner";
import {
    Server as ServerIcon,
    Activity,
    Cpu,
    Search,
    Radio,
    LayoutGrid,
    List,
    Copy,
    Check,
    ArrowUpRight,
} from "lucide-react";
import StatCard from "@/app/components/client/StatCard";
import { ServerCard, ServerCardSkeleton } from "@/app/components/client/ServerCard";
import OsIcon from "@/app/components/client/OsIcon";
import { StatusBadge } from "@/app/components/ui/badge";
import { ResourceBar } from "@/app/components/ui/progress";
import { EmptyState, InlineErrorPanel } from "@/app/components/ui/primitives";
import { usePolling } from "@/app/hooks/usePolling";
import { ClientDashboardData, ClientServer, formatGib } from "@/lib/clientserver";
import { cn } from "@/app/components/ui/cn";

interface ServerListContentProps {
    initial: ClientDashboardData;
}

type StatusFilter = "all" | "running" | "stopped";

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
            className="inline-flex items-center gap-1.5 rounded-sm border border-border bg-surface-sunken px-2 py-1 font-mono text-xs tabular-nums text-foreground transition-colors hover:border-border-strong hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label={`Copy IP ${ip}`}
        >
            <span>{ip}</span>
            {copied ? (
                <Check className="h-3 w-3 text-status-running" aria-hidden="true" />
            ) : (
                <Copy className="h-3 w-3 text-subtle-foreground" aria-hidden="true" />
            )}
        </button>
    );
}

export default function ServerListContent({ initial }: ServerListContentProps) {
    const [servers] = useState<ClientServer[]>(initial.servers);
    const [query, setQuery] = useState("");
    const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
    const [viewMode, setViewMode] = useState<"grid" | "table">("table");

    const { data: polled, lastUpdated, error, refresh } = usePolling<ClientDashboardData>(
        async () => {
            const res = await axios.get<ClientDashboardData>("/api/client/stats");
            return res.data;
        },
        6000,
        true,
    );

    const liveServers = polled?.servers ?? servers;
    const activeServers = useMemo(() => liveServers, [liveServers]);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        return activeServers.filter((s) => {
            const matchesQuery =
                !q ||
                s.name.toLowerCase().includes(q) ||
                (s.ip || "").toLowerCase().includes(q);
            const matchesStatus =
                statusFilter === "all" ||
                (statusFilter === "running" && s.status === "RUNNING") ||
                (statusFilter === "stopped" && (s.status === "STOPPED" || s.status === "OFFLINE"));
            return matchesQuery && matchesStatus;
        });
    }, [activeServers, query, statusFilter]);

    const total = activeServers.length;
    const online = activeServers.filter((s) => s.status === "RUNNING").length;
    const stoppedCount = activeServers.filter((s) => s.status === "STOPPED" || s.status === "OFFLINE").length;
    const pctOnline = total > 0 ? Math.round((online / total) * 100) : 0;
    const totalCpu = activeServers.reduce((acc, s) => acc + s.cpuCores, 0);

    return (
        <div className="space-y-6 pb-24 md:pb-8">
            {error && (
                <InlineErrorPanel
                    message="Telemetry feed unavailable. Displaying cached server state."
                    onRetry={() => refresh()}
                />
            )}

            {/* Header */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-foreground">Servers</h1>
                    <p className="mt-1 text-[13px] text-muted-foreground">
                        Manage and monitor your cloud instances in real time.
                    </p>
                </div>
                <div
                    className={cn(
                        "inline-flex items-center gap-2 self-start rounded-full border px-3 py-1 text-[11px] font-medium tabular-nums",
                        error
                            ? "border-status-stopped/25 bg-status-stopped-bg text-status-stopped"
                            : "border-status-running/25 bg-status-running-bg text-status-running",
                    )}
                >
                    <Radio className={cn("h-3 w-3", !error && "animate-pulse")} aria-hidden="true" />
                    <span>
                        {error
                            ? "Telemetry offline"
                            : `Live · ${lastUpdated ? `${Math.max(0, Math.round((Date.now() - lastUpdated) / 1000))}s ago` : "synced"}`}
                    </span>
                </div>
            </div>

            {/* Fleet Stats */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
                <StatCard
                    label="Total Instances"
                    value={String(total)}
                    icon={<ServerIcon className="h-4 w-4" />}
                    sub={total === 0 ? "No active VPS" : `${total} provisioned`}
                    tone="info"
                />
                <StatCard
                    label="Running"
                    value={String(online)}
                    icon={<Activity className="h-4 w-4" />}
                    sub={`${pctOnline}% operational`}
                    tone={online > 0 ? "success" : "muted"}
                    showDot
                />
                <StatCard
                    label="Availability"
                    value={total > 0 ? `${pctOnline}%` : "-"}
                    icon={<Activity className="h-4 w-4" />}
                    sub="Fleet health"
                    progress={total > 0 ? { value: pctOnline, color: pctOnline === 100 ? "running" : pctOnline > 0 ? "pending" : "stopped" } : undefined}
                />
                <StatCard
                    label="Allocated Compute"
                    value={String(totalCpu)}
                    unit="vCPU"
                    icon={<Cpu className="h-4 w-4" />}
                    sub="Total assigned cores"
                />
            </div>

            {/* Filter & View Toolbar */}
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="flex flex-1 flex-wrap items-center gap-2.5">
                    <div className="relative w-full max-w-xs">
                        <Search className="absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-subtle-foreground" aria-hidden="true" />
                        <input
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Filter by hostname or IP..."
                            className="h-9 w-full rounded-sm border border-border bg-surface-sunken pr-3 pl-8 text-[13px] text-foreground outline-none transition-colors placeholder:text-subtle-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"
                            aria-label="Search servers"
                        />
                    </div>

                    <div
                        className="inline-flex items-center rounded-sm border border-border bg-surface-sunken p-0.5"
                        role="group"
                        aria-label="Filter by status"
                    >
                        {(
                            [
                                { key: "all", label: `All (${total})` },
                                { key: "running", label: `Running (${online})` },
                                { key: "stopped", label: `Stopped (${stoppedCount})` },
                            ] as Array<{ key: StatusFilter; label: string }>
                        ).map((item) => (
                            <button
                                key={item.key}
                                type="button"
                                onClick={() => setStatusFilter(item.key)}
                                aria-pressed={statusFilter === item.key}
                                className={cn(
                                    "rounded-sm px-2.5 py-1 text-[11px] font-medium tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                                    statusFilter === item.key
                                        ? "bg-surface text-foreground"
                                        : "text-muted-foreground hover:text-foreground",
                                )}
                            >
                                {item.label}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground sm:justify-end">
                    <span className="tabular-nums">
                        {filtered.length} {filtered.length === 1 ? "server" : "servers"}
                    </span>
                    <div className="inline-flex items-center rounded-sm border border-border bg-surface-sunken p-0.5">
                        <button
                            type="button"
                            onClick={() => setViewMode("table")}
                            className={cn(
                                "rounded-sm p-1.5 transition-colors",
                                viewMode === "table"
                                    ? "bg-surface text-foreground"
                                    : "text-muted-foreground hover:text-foreground",
                            )}
                            aria-label="Table view"
                            aria-pressed={viewMode === "table"}
                        >
                            <List className="h-3.5 w-3.5" />
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode("grid")}
                            className={cn(
                                "rounded-sm p-1.5 transition-colors",
                                viewMode === "grid"
                                    ? "bg-surface text-foreground"
                                    : "text-muted-foreground hover:text-foreground",
                            )}
                            aria-label="Grid view"
                            aria-pressed={viewMode === "grid"}
                        >
                            <LayoutGrid className="h-3.5 w-3.5" />
                        </button>
                    </div>
                </div>
            </div>

            {/* Server Display */}
            {filtered.length === 0 ? (
                <EmptyState
                    icon={<ServerIcon className="h-5 w-5" />}
                    title={liveServers.length === 0 ? "No servers found" : "No matching servers"}
                    description={
                        liveServers.length === 0
                            ? "There are currently no active VPS instances assigned to your account."
                            : "Try adjusting your search query or status filter."
                    }
                />
            ) : viewMode === "grid" ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {filtered.map((server) => (
                        <ServerCard key={server.id} server={server} variant="list" />
                    ))}
                </div>
            ) : (
                <div className="overflow-hidden rounded-md border border-border bg-surface">
                    <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left text-[13px]">
                            <thead>
                                <tr className="border-b border-border bg-surface-sunken text-[11px] font-medium uppercase tracking-wider text-subtle-foreground">
                                    <th className="px-4 py-2.5">Instance</th>
                                    <th className="px-4 py-2.5">Status</th>
                                    <th className="px-4 py-2.5">IPv4 Address</th>
                                    <th className="px-4 py-2.5">Resources</th>
                                    <th className="px-4 py-2.5">Memory</th>
                                    <th className="px-4 py-2.5 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {filtered.map((server) => {
                                    const displayStatus =
                                        server.status === "RUNNING" ? "Running" :
                                        server.status === "STOPPED" || server.status === "OFFLINE" ? "Stopped" :
                                        server.status === "SUSPENDED" ? "Suspended" : "Provisioning";

                                    const statusTone =
                                        displayStatus === "Running" ? "running" :
                                        displayStatus === "Stopped" ? "stopped" :
                                        displayStatus === "Suspended" ? "suspended" : "pending";

                                    const realMem = server.state?.memUsedMb ?? 0;
                                    const memPct = server.memoryTotalMb > 0 ? Math.min(100, Math.round((realMem / server.memoryTotalMb) * 100)) : 0;

                                    return (
                                        <tr key={server.id} className="h-12 transition-colors hover:bg-surface-hover">
                                            <td className="px-4 py-3">
                                                <div className="flex items-center gap-3">
                                                    <OsIcon os={server.os.icon} size={32} />
                                                    <div className="min-w-0">
                                                        <Link
                                                            href={`/client/servers/${server.id}`}
                                                            className="block truncate font-semibold text-foreground transition-colors hover:text-primary"
                                                        >
                                                            {server.name}
                                                        </Link>
                                                        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                                                            <span>{server.locationFlag}</span>
                                                            <span>{server.location}</span>
                                                        </div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-4 py-3">
                                                <StatusBadge
                                                    label={displayStatus}
                                                    tone={statusTone}
                                                    pulse={displayStatus === "Provisioning"}
                                                />
                                            </td>
                                            <td className="px-4 py-3">
                                                <TableIpCopy ip={server.ip} />
                                            </td>
                                            <td className="px-4 py-3 text-xs tabular-nums text-muted-foreground">
                                                {server.cpuCores} vCPU · {server.memoryTotalMb > 0 ? formatGib(server.memoryTotalMb / 1024, 0) : "-"}
                                            </td>
                                            <td className="px-4 py-3">
                                                {realMem > 0 && server.memoryTotalMb > 0 ? (
                                                    <div className="flex w-28 items-center gap-2">
                                                        <ResourceBar
                                                            value={memPct}
                                                            max={100}
                                                            color={memPct >= 90 ? "stopped" : memPct >= 70 ? "pending" : "primary"}
                                                            height="sm"
                                                        />
                                                        <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                                                            {memPct}%
                                                        </span>
                                                    </div>
                                                ) : (
                                                    <span className="text-xs text-subtle-foreground">—</span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <Link
                                                    href={`/client/servers/${server.id}`}
                                                    className="inline-flex h-8 items-center gap-1 rounded-sm border border-border-strong bg-surface px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                                >
                                                    <span>Manage</span>
                                                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                                                </Link>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
}

export const ServerListSkeletonGrid = () => (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
            <ServerCardSkeleton key={i} variant="list" />
        ))}
    </div>
);
