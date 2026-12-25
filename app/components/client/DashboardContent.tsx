"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import axios from "axios";
import { toast } from "sonner";
import {
    ArrowLeftRightIcon,
    ArrowUpRightIcon,
    BookmarkIcon,
    CpuIcon,
    MemoryIcon,
    ServerStackIcon,
} from "@/app/components/icons/AdminIcons";
import { ServerCard } from "@/app/components/client/ServerCard";
import { TaskTable } from "@/app/components/client/TaskTable";
import { EmptyState, InlineErrorPanel } from "@/app/components/ui/primitives";
import { Tabs, TabsList, TabsTrigger } from "@/app/components/ui/tabs";
import { usePolling } from "@/app/hooks/usePolling";
import { ClientDashboardData, ClientServer, ClientTask } from "@/lib/clientserver";

interface DashboardContentProps {
    initial: ClientDashboardData;
}

type ServerTab = "recent" | "bookmarked";

export default function DashboardContent({ initial }: DashboardContentProps) {
    const [servers, setServers] = useState<ClientServer[]>(initial.servers);
    const [traffic, setTraffic] = useState(initial.traffic);
    const [tasks, setTasks] = useState<ClientTask[]>(initial.tasks || []);
    const [tab, setTab] = useState<ServerTab>("recent");
    const [pollError, setPollError] = useState<string | null>(null);
    const [, startTransition] = useTransition();

    const { data: polled, refresh } = usePolling<ClientDashboardData>(
        async () => {
            try {
                const res = await axios.get<ClientDashboardData>("/api/client/stats?fresh=true");
                setPollError(null);
                return res.data;
            } catch (err: unknown) {
                setPollError("Could not refresh server usage. Showing the last readings.");
                throw err;
            }
        },
        8000,
        true,
    );

    useEffect(() => {
        if (!polled) return;
        startTransition(() => {
            setServers(polled.servers);
            setTraffic(polled.traffic);
            if (polled.tasks) {
                setTasks(polled.tasks);
            }
        });
    }, [polled]);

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

    const visibleServers =
        tab === "bookmarked" ? servers.filter((s) => s.bookmarked) : servers;

    const runningCount = servers.filter((s) => s.status === "RUNNING").length;
    const totalCpu = servers.reduce((sum, s) => sum + s.cpuCores, 0);
    const totalMemoryGib =
        servers.reduce((sum, s) => sum + s.memoryTotalMb, 0) / 1024;
    const trafficAvailable = servers.some((s) => s.state?.trafficAvailable);
    const trafficValue = !trafficAvailable
        ? "—"
        : traffic.totalGb >= 1024
          ? `${(traffic.totalGb / 1024).toFixed(2)} TiB`
          : `${traffic.totalGb.toFixed(2)} GiB`;

    const kpis = [
        {
            key: "running",
            label: "Running",
            value: `${runningCount} / ${servers.length}`,
            icon: <ServerStackIcon size={16} aria-hidden="true" />,
            foot: (
                <span className="ch-pill ch-pill-ok">
                    {runningCount} online
                </span>
            ),
        },
        {
            key: "cpu",
            label: "Virtual CPUs",
            value: totalCpu.toLocaleString(),
            icon: <CpuIcon size={16} aria-hidden="true" />,
            foot: <span className="truncate">Allocated cores</span>,
        },
        {
            key: "memory",
            label: "Memory",
            value: `${totalMemoryGib.toLocaleString(undefined, { maximumFractionDigits: 1 })} GiB`,
            icon: <MemoryIcon size={16} aria-hidden="true" />,
            foot: <span className="truncate">Allocated RAM</span>,
        },
        {
            key: "traffic",
            label: "Data transferred",
            value: trafficValue,
            icon: <ArrowLeftRightIcon size={16} aria-hidden="true" />,
            foot: <span className="truncate">Current billing period</span>,
        },
    ];

    return (
        <div className="space-y-5 pb-10">
            {pollError && (
                <InlineErrorPanel
                    message={pollError}
                    onRetry={() => {
                        setPollError(null);
                        refresh();
                    }}
                />
            )}

            {/* ── Console bar ── */}
            <header className="ch-panel-depth flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3.5 sm:px-5">
                <div className="flex min-w-0 items-center gap-3">
                    <span className="ch-panel-icon">
                        <ServerStackIcon size={18} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                        <p className="ch-eyebrow">Cloud console</p>
                        <h1 className="truncate text-xl font-semibold tracking-tight text-foreground">
                            Server overview
                        </h1>
                    </div>
                </div>
                <Link
                    href="/client/servers"
                    className="ch-btn-3d ch-btn-3d-primary shrink-0"
                >
                    All servers
                    <ArrowUpRightIcon size={14} aria-hidden="true" />
                </Link>
            </header>

            {/* ── Readouts ── */}
            <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {kpis.map((kpi) => (
                    <div key={kpi.key} className="ch-kpi rounded-xl p-4">
                        <div className="flex items-start justify-between gap-2">
                            <dt className="ch-eyebrow truncate">{kpi.label}</dt>
                            <span
                                className="shrink-0 text-[color:var(--ch-accent)]"
                                aria-hidden="true"
                            >
                                {kpi.icon}
                            </span>
                        </div>
                        <dd className="ch-readout mt-2.5 truncate text-xl font-semibold leading-tight text-foreground sm:text-2xl">
                            {kpi.value}
                        </dd>
                        <div className="mt-2 flex min-h-[22px] items-center text-[11px] text-muted-foreground">
                            {kpi.foot}
                        </div>
                    </div>
                ))}
            </dl>

            <section aria-label="Servers">
                <div className="space-y-4">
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
                                    All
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
                            {visibleServers.length} {visibleServers.length === 1 ? "server" : "servers"}
                        </span>
                    </div>

                    {visibleServers.length === 0 ? (
                        <EmptyState
                            icon={
                                tab === "bookmarked" ? (
                                    <BookmarkIcon size={20} />
                                ) : (
                                    <ServerStackIcon size={20} />
                                )
                            }
                            title={
                                tab === "bookmarked"
                                    ? "No bookmarked servers"
                                    : "No servers yet"
                            }
                            description={
                                tab === "bookmarked"
                                    ? "Click the bookmark icon on any server card to pin it here."
                                    : "You don't have any servers provisioned yet."
                            }
                        />
                    ) : (
                        <div key={tab} className="instance-grid switch-in">
                            {visibleServers.map((server) => (
                                <ServerCard
                                    key={server.id}
                                    server={server}
                                    variant="compact"
                                    onBookmark={toggleBookmark}
                                    onActionComplete={() => refresh()}
                                />
                            ))}
                        </div>
                    )}
                </div>
            </section>

            <div className="border-t border-border pt-5">
                <TaskTable tasks={tasks} showServer limit={6} title="Recent activity" emptyText="No recent tasks." />
            </div>
        </div>
    );
}
