"use client";

import { useState } from "react";
import Link from "next/link";
import axios from "axios";
import { toast } from "sonner";
import {
    Bookmark,
    Play,
    RotateCcw,
    Square,
    Terminal,
    Copy,
} from "lucide-react";
import { Skeleton } from "@/app/components/ui/skeleton";
import {
    ContextMenu,
    ContextMenuContent,
    ContextMenuItem,
    ContextMenuLabel,
    ContextMenuSeparator,
    ContextMenuTrigger,
} from "@/app/components/ui/context-menu";
import OsIcon from "@/app/components/client/OsIcon";
import { ClientServer } from "@/lib/clientserver";
import { cn } from "@/app/components/ui/cn";

interface ServerCardProps {
    server: ClientServer;
    variant?: "compact" | "list";
    onBookmark?: (id: string, bookmarked: boolean) => void;
    onActionComplete?: () => void;
}

export function ServerCardSkeleton({ variant = "compact" }: { variant?: "compact" | "list" }) {
    return (
        <div
            className="rounded-xl border border-border bg-card p-5"
            aria-hidden="true"
        >
            <div className="flex items-center gap-3">
                <Skeleton className="h-6 w-6 rounded-full" />
                <Skeleton className="h-4 w-36" />
            </div>
            <Skeleton className="mt-2.5 h-3.5 w-48" />
            <Skeleton className="mt-4 h-7 w-full rounded" />
            <Skeleton className={cn("mt-3 w-full rounded-md", variant === "list" ? "h-9" : "h-9")} />
        </div>
    );
}

export function ServerCard({ server, onBookmark, onActionComplete }: ServerCardProps) {
    const [pendingAction, setPendingAction] = useState<string | null>(null);
    const href = `/client/servers/${server.id}`;

    const packageName =
        server.vfDetails?.package?.name ||
        server.vfDetails?.plan?.name ||
        null;
    const subtitle = [packageName, server.location].filter(Boolean).join(" · ");

    const isTrafficLimited = Boolean(
        server.vfDetails?.trafficLimited ||
        server.vfDetails?.network?.trafficLimited ||
        (server.vfDetails?.traffic?.allowance &&
            server.state?.traffic?.total &&
            server.state.traffic.total >= server.vfDetails.traffic.allowance),
    );

    const isRunning = server.status === "RUNNING";
    const isStopped = server.status === "STOPPED" || server.status === "OFFLINE";
    const isSuspended = server.suspended || server.status === "SUSPENDED";

    const statusLabel = isRunning
        ? "ACTIVE"
        : isStopped
          ? "STOPPED"
          : isSuspended
            ? "SUSPENDED"
            : "PROVISIONING";

    const statusClasses = isRunning
        ? "bg-emerald-500/10 text-emerald-600 dark:bg-[#0a292a] dark:text-[#14b8a6]"
        : isStopped
          ? "bg-red-500/10 text-red-600 dark:bg-[#2b1215] dark:text-[#f87171]"
          : isSuspended
            ? "bg-surface-sunken text-muted-foreground"
            : "bg-amber-500/10 text-amber-600 dark:bg-[#2d1e0f] dark:text-[#d97706]";

    const runPower = async (action: "boot" | "restart" | "shutdown", label: string) => {
        if (pendingAction) return;
        setPendingAction(action);
        try {
            await axios.post(`/api/vps/${server.id}/power`, { action });
            toast.success(`${label} queued`, { description: server.name });
            onActionComplete?.();
        } catch (err: unknown) {
            const msg = axios.isAxiosError(err)
                ? (err.response?.data as { error?: string } | undefined)?.error
                : undefined;
            toast.error(msg || `Failed to ${label.toLowerCase()} server`);
        } finally {
            setPendingAction(null);
        }
    };

    const copyIpv4 = async () => {
        if (!server.ip) {
            toast.error("No IPv4 address assigned");
            return;
        }
        try {
            await navigator.clipboard.writeText(server.ip);
            toast.success("IPv4 address copied", { description: server.ip });
        } catch {
            toast.error("Could not copy IPv4 address");
        }
    };

    const openConsole = () => {
        if (isSuspended) {
            toast.error("Console unavailable while server is suspended");
            return;
        }
        window.open(`/api/vps/${server.id}/vnc`, "_blank", "noopener,noreferrer");
    };

    return (
        <ContextMenu>
            <ContextMenuTrigger asChild>
                <div className="flex flex-col justify-between rounded-xl border border-border bg-card p-5 transition-colors duration-150 hover:border-border-strong">
                    <div>
                        {/* Header: OS Icon + Name + Optional Traffic Limited / Bookmark */}
                        <div className="flex items-start justify-between gap-3">
                            <div className="flex min-w-0 items-center gap-2.5">
                                <OsIcon os={server.os.icon} size={24} />
                                <Link
                                    href={href}
                                    className="truncate text-[17px] font-medium tracking-tight text-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                >
                                    {server.name}
                                </Link>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                                {isTrafficLimited && (
                                    <span className="inline-flex items-center rounded bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-amber-600 dark:bg-[#2d1e0f] dark:text-[#d97706]">
                                        TRAFFIC LIMITED
                                    </span>
                                )}
                                {onBookmark && (
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            onBookmark(server.id, !server.bookmarked);
                                        }}
                                        className={cn(
                                            "flex h-7 w-7 items-center justify-center rounded border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                                            server.bookmarked
                                                ? "border-primary/30 bg-primary-soft text-primary"
                                                : "border-transparent text-muted-foreground hover:bg-surface-hover hover:text-foreground",
                                        )}
                                        aria-label={server.bookmarked ? "Remove bookmark" : "Bookmark this server"}
                                    >
                                        <Bookmark
                                            className="h-3.5 w-3.5"
                                            style={{ fill: server.bookmarked ? "currentColor" : "none" }}
                                        />
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Flag + Location */}
                        <p className="mt-1.5 flex items-center gap-2 text-xs text-muted-foreground">
                            <span aria-hidden="true">{server.locationFlag}</span>
                            <span className="truncate">{subtitle || "Cloud VPS"}</span>
                        </p>
                    </div>

                    <div className="mt-4 space-y-3">
                        {/* Full-width Status Pill */}
                        <div
                            className={cn(
                                "w-full rounded py-1.5 text-center text-[11px] font-semibold uppercase tracking-wider",
                                statusClasses,
                            )}
                        >
                            {statusLabel}
                        </div>

                        {/* Full-width VirtFusion Blue Manage Button */}
                        <Link
                            href={href}
                            className="flex w-full items-center justify-center rounded-md bg-[#1558a6] py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#1d63b8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                            Manage
                        </Link>
                    </div>
                </div>
            </ContextMenuTrigger>

            <ContextMenuContent className="w-48">
                <ContextMenuLabel className="truncate">{server.name}</ContextMenuLabel>
                <ContextMenuSeparator />
                <ContextMenuItem
                    disabled={Boolean(pendingAction) || isSuspended || isRunning}
                    onSelect={() => runPower("boot", "Start")}
                >
                    <Play className="h-3.5 w-3.5 text-status-running" />
                    Start
                </ContextMenuItem>
                <ContextMenuItem
                    disabled={Boolean(pendingAction) || isSuspended || !isRunning}
                    onSelect={() => runPower("restart", "Restart")}
                >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restart
                </ContextMenuItem>
                <ContextMenuItem
                    variant="destructive"
                    disabled={Boolean(pendingAction) || isSuspended || !isRunning}
                    onSelect={() => runPower("shutdown", "Stop")}
                >
                    <Square className="h-3.5 w-3.5" />
                    Stop
                </ContextMenuItem>
                <ContextMenuSeparator />
                <ContextMenuItem disabled={isSuspended} onSelect={openConsole}>
                    <Terminal className="h-3.5 w-3.5" />
                    Open Console
                </ContextMenuItem>
                <ContextMenuItem disabled={!server.ip} onSelect={copyIpv4}>
                    <Copy className="h-3.5 w-3.5" />
                    Copy IPv4
                </ContextMenuItem>
            </ContextMenuContent>
        </ContextMenu>
    );
}

export default ServerCard;
