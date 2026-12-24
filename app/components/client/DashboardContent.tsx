"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import axios from "axios";
import { toast } from "sonner";
import { Server as ServerIcon, Bookmark, Cpu, MemoryStick, ArrowLeftRight, ArrowUpRight } from "lucide-react";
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

            <header className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-2xl font-semibold tracking-tight">Server overview</h1>
                <Link href="/client/servers" className="flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground">All servers <ArrowUpRight size={16}/></Link>
            </header>
            <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {([
                    [ServerIcon,"Running", servers.filter(s => s.status === 'RUNNING').length + ' / ' + servers.length, 'text-emerald-500'],
                    [Cpu,"Virtual CPUs", servers.reduce((sum,s) => sum + s.cpuCores, 0), 'text-sky-500'],
                    [MemoryStick,"Memory", (servers.reduce((sum,s) => sum + s.memoryTotalMb, 0)/1024).toLocaleString(undefined,{maximumFractionDigits:1}) + ' GiB', 'text-teal-500'],
                    [ArrowLeftRight,"Data transferred", servers.some(s => s.state?.trafficAvailable) ? (traffic.totalGb>=1024 ? (traffic.totalGb/1024).toFixed(2)+' TiB' : traffic.totalGb.toFixed(2)+' GiB') : '—', 'text-orange-500'],
                ] as const).map(([Icon,label,value,tint]) => <div key={label} className="rounded-xl border border-border bg-surface p-4 sm:p-5">
                    <dt className="flex items-center gap-2 text-xs font-medium text-muted-foreground"><Icon size={17} className={tint}/>{label}</dt>
                    <dd className="mt-3 text-xl font-semibold tracking-tight tabular-nums md:text-2xl">{value}</dd>
                </div>)}
            </dl>
            <section aria-label="Servers">
                <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <Tabs value={tab} onValueChange={(v) => setTab(v as ServerTab)}>
                            <TabsList
                                aria-label="Server filter"
                                className="inline-flex h-auto items-center rounded-lg border border-border bg-surface-sunken p-1"
                            >
                                <TabsTrigger
                                    value="recent"
                                    className="rounded-md px-3 py-1.5 text-xs font-medium text-muted-foreground transition-all duration-150 hover:text-foreground data-[state=active]:bg-surface data-[state=active]:text-foreground data-[state=active]:shadow-xs"
                                >
                                    All
                                </TabsTrigger>
                                <TabsTrigger
                                    value="bookmarked"
                                    className="rounded-md px-3 py-1.5 text-xs font-medium text-muted-foreground transition-all duration-150 hover:text-foreground data-[state=active]:bg-surface data-[state=active]:text-foreground data-[state=active]:shadow-xs"
                                >
                                    Bookmarked
                                </TabsTrigger>
                            </TabsList>
                        </Tabs>
                        <span className="text-xs text-muted-foreground">
                            {visibleServers.length} {visibleServers.length === 1 ? "server" : "servers"}
                        </span>
                    </div>

                    {visibleServers.length === 0 ? (
                        <EmptyState
                            icon={
                                tab === "bookmarked" ? (
                                    <Bookmark className="h-5 w-5" />
                                ) : (
                                    <ServerIcon className="h-5 w-5" />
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
