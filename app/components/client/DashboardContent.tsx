"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import axios from "axios";
import { toast } from "sonner";
import {
    Server as ServerIcon, Activity, Cpu, MemoryStick,
    ArrowUpRight, Bookmark, PlusCircle
} from "lucide-react";
import { StatCard } from "@/app/components/client/StatCard";
import { AccountCard } from "@/app/components/client/AccountCard";
import { CompactNotificationsPanel } from "@/app/components/client/NotificationsCard";
import { TrafficChart, TrafficSample } from "@/app/components/client/TrafficChart";
import { ServerCard } from "@/app/components/client/ServerCard";
import { EmptyState, InlineErrorPanel } from "@/app/components/ui/primitives";
import { usePolling } from "@/app/hooks/usePolling";
import { ClientDashboardData, ClientServer } from "@/lib/clientserver";
import { cn } from "@/app/components/ui/cn";

interface DashboardContentProps {
    initial: ClientDashboardData;
}

type ServerFilter = "all" | "bookmarked";

export default function DashboardContent({ initial }: DashboardContentProps) {
    const [servers, setServers] = useState<ClientServer[]>(initial.servers);
    const [traffic, setTraffic] = useState(initial.traffic);
    const [filter, setFilter]   = useState<ServerFilter>("all");
    const [pollError, setPollError] = useState<string | null>(null);
    const samplesRef            = useRef<TrafficSample[]>([]);
    const [, forceTick]         = useState(0);
    const [, startTransition]   = useTransition();

    const { data: polled, refresh } = usePolling<ClientDashboardData>(
        async () => {
            try {
                const res = await axios.get<ClientDashboardData>("/api/client/stats");
                setPollError(null);
                return res.data;
            } catch (err: unknown) {
                setPollError("Telemetry feed unavailable. Cached metrics shown.");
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
            const sample: TrafficSample = {
                t:       Date.now(),
                rxGb:    polled.traffic?.rxGb || 0,
                txGb:    polled.traffic?.txGb || 0,
                totalGb: polled.traffic?.totalGb || 0,
            };
            samplesRef.current = [...samplesRef.current.slice(-40), sample];
            forceTick(n => n + 1);
        });
    }, [polled]);

    const toggleBookmark = async (serverId: string, next: boolean) => {
        setServers(prev => prev.map(s => s.id === serverId ? { ...s, bookmarked: next } : s));
        try {
            await axios.patch(`/api/client/servers/${serverId}/bookmark`, { bookmarked: next });
            toast.success(next ? "Server bookmarked" : "Bookmark removed");
        } catch {
            setServers(prev => prev.map(s => s.id === serverId ? { ...s, bookmarked: !next } : s));
            toast.error("Could not update bookmark");
        }
    };

    const total           = servers.length;
    const online          = servers.filter(s => s.status === "RUNNING").length;
    const pctOnline       = total > 0 ? Math.round((online / total) * 100) : 0;
    const totalCpu        = servers.reduce((a, s) => a + s.cpuCores, 0);
    const totalRamGb      = servers.reduce((a, s) => a + s.memoryTotalMb, 0) / 1024;
    const bookmarkedCount = servers.filter(s => s.bookmarked).length;

    const visibleServers  = filter === "bookmarked"
        ? servers.filter(s => s.bookmarked)
        : servers;

    const hour = new Date().getHours();
    const greeting =
        hour < 12 ? "Good morning" :
        hour < 17 ? "Good afternoon" :
                    "Good evening";

    const formattedDate = new Date().toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
    });

    const canDeploy = initial.user?.role !== "SUSPENDED";
    const hasTraffic = Boolean(traffic && (traffic.totalGb > 0 || samplesRef.current.length > 0));

    return (
        <div className="space-y-6 pb-12">
            {pollError && (
                <InlineErrorPanel
                    message={pollError}
                    onRetry={() => {
                        setPollError(null);
                        refresh();
                    }}
                />
            )}

            {/* Page Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <p className="mb-1 text-xs font-medium uppercase tracking-wider text-subtle-foreground">
                        {formattedDate}
                    </p>
                    <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                        {greeting}, {initial.user.name.split(" ")[0]}
                    </h1>
                    <p className="mt-1 text-[13px] text-muted-foreground">
                        {total === 0
                            ? "No servers provisioned yet."
                            : `${total} server${total !== 1 ? "s" : ""} active · ${online} running`}
                    </p>
                </div>

                <div>
                    {canDeploy ? (
                        <Link
                            href="/client/servers"
                            className="inline-flex h-9 items-center justify-center gap-2 rounded-sm bg-primary px-4 text-[13px] font-medium text-primary-foreground transition-colors duration-150 hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
                        >
                            <PlusCircle className="h-4 w-4" aria-hidden="true" />
                            <span>Deploy server</span>
                        </Link>
                    ) : (
                        <a
                            href="mailto:support@vexanode.com"
                            className="inline-flex h-9 items-center justify-center gap-2 rounded-sm border border-border-strong bg-surface px-4 text-[13px] font-medium text-foreground transition-colors duration-150 hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                            <span>Contact support</span>
                        </a>
                    )}
                </div>
            </div>

            {total === 0 ? (
                <div className="grid grid-cols-1 gap-6 pt-2 lg:grid-cols-3">
                    <div className="lg:col-span-2">
                        <EmptyState
                            icon={<ServerIcon className="h-5 w-5" />}
                            title="No servers yet"
                            description="You don't have any servers provisioned. Deploy your first cloud instance to begin hosting your applications."
                            action={
                                <Link
                                    href="/client/servers"
                                    className="inline-flex h-9 items-center justify-center gap-2 rounded-sm bg-primary px-4 text-[13px] font-medium text-primary-foreground transition-colors duration-150 hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                >
                                    <PlusCircle className="h-4 w-4" aria-hidden="true" />
                                    <span>Deploy server</span>
                                </Link>
                            }
                            className="h-full"
                        />
                    </div>

                    <div className="space-y-6">
                        <AccountCard account={initial.user} />
                        <CompactNotificationsPanel />
                    </div>
                </div>
            ) : (
                <>
                    {/* 4 Stat Cards */}
                    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                        <StatCard
                            label="Active servers"
                            value={String(total)}
                            icon={<ServerIcon className="h-4 w-4" />}
                            sub={bookmarkedCount > 0 ? `${bookmarkedCount} bookmarked` : `${total} provisioned`}
                            tone="info"
                            showDot
                        />
                        <StatCard
                            label="Online"
                            value={`${online}/${total}`}
                            icon={<Activity className="h-4 w-4" />}
                            sub={total > 0 ? `${pctOnline}% operational` : "-"}
                            tone={pctOnline === 100 ? "success" : pctOnline > 0 ? "warning" : "danger"}
                            showDot
                            progress={{
                                value: pctOnline,
                                color: pctOnline === 100 ? "running" : pctOnline > 0 ? "pending" : "stopped",
                            }}
                        />
                        <StatCard
                            label="Compute"
                            value={totalCpu > 0 ? String(totalCpu) : "-"}
                            unit="vCPU"
                            icon={<Cpu className="h-4 w-4" />}
                            sub="Total allocated cores"
                        />
                        <StatCard
                            label="Memory"
                            value={totalRamGb > 0 ? totalRamGb.toFixed(1) : "-"}
                            unit="GB"
                            icon={<MemoryStick className="h-4 w-4" />}
                            sub="Total allocated RAM"
                        />
                    </div>

                    {/* Server List Section */}
                    <section aria-labelledby="servers-section-title" className="space-y-3">
                        <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                                <h2 id="servers-section-title" className="text-sm font-semibold tracking-tight text-foreground">
                                    Servers
                                </h2>
                                <span className="rounded-full border border-border bg-surface-sunken px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-muted-foreground">
                                    {total}
                                </span>
                            </div>

                            {bookmarkedCount > 0 && (
                                <div
                                    className="flex items-center rounded-sm border border-border bg-surface-sunken p-0.5"
                                    role="group"
                                    aria-label="Server filter"
                                >
                                    <button
                                        type="button"
                                        onClick={() => setFilter("all")}
                                        className={cn(
                                            "rounded-sm px-2.5 py-1 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                                            filter === "all"
                                                ? "bg-surface text-foreground"
                                                : "text-muted-foreground hover:text-foreground",
                                        )}
                                        aria-pressed={filter === "all"}
                                    >
                                        All ({total})
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setFilter("bookmarked")}
                                        className={cn(
                                            "flex items-center gap-1 rounded-sm px-2.5 py-1 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                                            filter === "bookmarked"
                                                ? "bg-surface text-foreground"
                                                : "text-muted-foreground hover:text-foreground",
                                        )}
                                        aria-pressed={filter === "bookmarked"}
                                    >
                                        <Bookmark className="h-3 w-3" aria-hidden="true" />
                                        Bookmarked ({bookmarkedCount})
                                    </button>
                                </div>
                            )}

                            <Link
                                href="/client/servers"
                                className="inline-flex items-center gap-1 rounded-sm text-xs font-medium text-primary transition-colors duration-150 hover:text-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            >
                                View all <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </Link>
                        </div>

                        {visibleServers.length === 0 ? (
                            <EmptyState
                                icon={<Bookmark className="h-5 w-5" />}
                                title="No bookmarked servers"
                                description="Click the bookmark icon on any server card to pin it here."
                            />
                        ) : (
                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                {visibleServers.map(server => (
                                    <ServerCard
                                        key={server.id}
                                        server={server}
                                        variant="compact"
                                        onBookmark={toggleBookmark}
                                    />
                                ))}
                            </div>
                        )}
                    </section>

                    {/* Traffic Chart + Account Panel */}
                    <div className="grid grid-cols-1 gap-6 pt-2 lg:grid-cols-3">
                        {hasTraffic && (
                            <div className="lg:col-span-2">
                                <TrafficChart traffic={traffic} samples={samplesRef.current} />
                            </div>
                        )}
                        <div className={hasTraffic ? "lg:col-span-1" : "lg:col-span-3"}>
                            <AccountCard account={initial.user} />
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}
