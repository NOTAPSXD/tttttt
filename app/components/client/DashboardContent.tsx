"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import axios from "axios";
import { toast } from "sonner";
import { Server as ServerIcon, Bookmark } from "lucide-react";
import { AccountCard } from "@/app/components/client/AccountCard";
import { CompactNotificationsPanel } from "@/app/components/client/NotificationsCard";
import { TrafficChart, TrafficSample } from "@/app/components/client/TrafficChart";
import { ServerCard } from "@/app/components/client/ServerCard";
import { TaskTable } from "@/app/components/client/TaskTable";
import { EmptyState, InlineErrorPanel } from "@/app/components/ui/primitives";
import { usePolling } from "@/app/hooks/usePolling";
import { ClientDashboardData, ClientServer, ClientTask } from "@/lib/clientserver";
import { cn } from "@/app/components/ui/cn";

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
    const samplesRef = useRef<TrafficSample[]>([]);
    const [, forceTick] = useState(0);
    const [, startTransition] = useTransition();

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
            if (polled.tasks) {
                setTasks(polled.tasks);
            }
            const sample: TrafficSample = {
                t: Date.now(),
                rxGb: polled.traffic?.rxGb || 0,
                txGb: polled.traffic?.txGb || 0,
                totalGb: polled.traffic?.totalGb || 0,
            };
            samplesRef.current = [...samplesRef.current.slice(-40), sample];
            forceTick((n) => n + 1);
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

            {/* Top Cards: Account, Notifications, Traffic Consumption */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                <AccountCard account={initial.user} />
                <CompactNotificationsPanel />
                <TrafficChart traffic={traffic} samples={samplesRef.current} />
            </div>

            {/* Segmented Recent | Bookmarked Tabs + Server Cards */}
            <section aria-label="Servers" className="rounded-xl border border-border bg-sidebar p-1.5 sm:p-2.5">
                <div className="space-y-4 rounded-xl bg-background p-4 shadow-sm sm:p-5">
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
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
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

            {/* Recently Completed Tasks */}
            <div className="rounded-xl border border-border bg-sidebar p-1.5 sm:p-2.5">
                <div className="rounded-xl bg-background p-4 shadow-sm sm:p-5">
                    <TaskTable
                        tasks={tasks}
                        showServer
                        limit={6}
                        title="Recently Completed Tasks"
                        emptyText="No recently completed tasks."
                    />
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
