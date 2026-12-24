"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import { toast } from "sonner";
import {
    Bookmark,
    Check,
    Copy,
    Play,
    RotateCcw,
    Square,
    Terminal,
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
import { ClientServer, formatGib } from "@/lib/clientserver";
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
            className={cn(
                "rounded-xl border border-border bg-surface p-4",
                variant === "list" && "min-h-[124px]",
            )}
            aria-hidden="true"
        >
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-2">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-3 w-48" />
                </div>
                <Skeleton className="size-7 rounded-md" />
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-border/50 pt-3">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-3 w-28" />
            </div>
        </div>
    );
}

export function ServerCard({ server, onBookmark, onActionComplete }: ServerCardProps) {
    const router = useRouter();
    const [pendingAction, setPendingAction] = useState<string | null>(null);
    const [copiedIp, setCopiedIp] = useState(false);
    const href = `/client/servers/${server.id}`;

    const isRunning = server.status === "RUNNING";
    const isStopped = server.status === "STOPPED" || server.status === "OFFLINE";
    const isSuspended = server.suspended || server.status === "SUSPENDED";

    const statusText = isRunning
        ? "Running"
        : isStopped
          ? "Stopped"
          : isSuspended
            ? "Suspended"
            : "Pending";

    const statusDotClass = isRunning
        ? "bg-emerald-500"
        : isStopped
          ? "bg-red-500"
          : isSuspended
            ? "bg-muted-foreground"
            : "bg-amber-500";

    const cpuLabel = server.cpuCores > 0 ? `${server.cpuCores} vCPU` : null;
    const ramLabel =
        server.memoryTotalMb > 0
            ? server.memoryTotalMb >= 1024
                ? formatGib(
                      server.memoryTotalMb / 1024,
                      server.memoryTotalMb % 1024 === 0 ? 0 : 1,
                  )
                : `${server.memoryTotalMb} MB`
            : null;

    const subtitle = [server.location, cpuLabel, ramLabel]
        .filter(Boolean)
        .join(" · ");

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
            setCopiedIp(true);
            toast.success("IPv4 address copied", { description: server.ip });
            setTimeout(() => setCopiedIp(false), 1500);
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

    const handleCardClick = () => {
        router.push(href);
    };

    return (
        <ContextMenu>
            <ContextMenuTrigger asChild>
                <div
                    role="link"
                    tabIndex={0}
                    onClick={handleCardClick}
                    onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleCardClick();
                        }
                    }}
                    className="group relative flex h-full cursor-pointer flex-col justify-between rounded-xl border border-border bg-surface p-4 transition-all duration-200 hover:border-border-strong hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                    {/* Top-right status dot */}
                    <span
                        title={statusText}
                        aria-label={`Status: ${statusText}`}
                        className={cn(
                            "absolute top-2.5 right-2.5 size-2.5 rounded-full ring-2 ring-surface",
                            statusDotClass,
                        )}
                    />

                    {/* Header row */}
                    <div className="flex items-start justify-between gap-3 pr-4">
                        <div className="min-w-0 flex-1">
                            <h3 className="truncate text-sm font-medium text-foreground">
                                {server.name}
                            </h3>
                            <p className="mt-1 truncate text-xs text-muted-foreground">
                                {subtitle || "Cloud VPS"}
                            </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                            <OsIcon os={server.os.icon} size={28} className="size-7" />
                            {onBookmark && (
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        onBookmark(server.id, !server.bookmarked);
                                    }}
                                    className={cn(
                                        "flex h-7 w-7 items-center justify-center rounded-md border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                                        server.bookmarked
                                            ? "border-border-strong bg-surface-sunken text-foreground"
                                            : "border-transparent text-subtle-foreground opacity-70 hover:bg-surface-hover hover:text-foreground group-hover:opacity-100",
                                    )}
                                    aria-label={server.bookmarked ? "Remove bookmark" : "Bookmark this server"}
                                    title={server.bookmarked ? "Remove bookmark" : "Bookmark server"}
                                >
                                    <Bookmark
                                        className="h-3.5 w-3.5"
                                        style={{ fill: server.bookmarked ? "currentColor" : "none" }}
                                    />
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="mt-5 grid grid-cols-2 gap-5">
                        {[
                            {label:'CPU', value:server.state?.cpuPct, color:'bg-sky-500'},
                            {label:'Memory', value:server.state?.memPct, color:'bg-teal-500'}
                        ].map(({label, value, color}) => (
                            <div key={label}>
                                <div className="flex justify-between text-xs text-muted-foreground">
                                    {label}<span className="font-mono text-foreground">{value == null ? '—' : Math.round(value) + '%'}</span>
                                </div>
                                <div className="mt-2 h-1 overflow-hidden rounded-full bg-border">
                                    {value != null && <div className={'h-full transition-[width] ' + color} style={{width:Math.min(100,value)+'%'}} />}
                                </div>
                            </div>
                        ))}
                    </div>
                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-border/50 pt-3 text-xs text-subtle-foreground">
                        <span className="font-medium text-muted-foreground">
                            {statusText}
                        </span>

                        <div className="flex items-center gap-2.5">
                            {server.ip && (
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        copyIpv4();
                                    }}
                                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-muted-foreground transition-colors hover:bg-surface-sunken hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                    title="Copy IPv4"
                                    aria-label={`Copy IPv4 ${server.ip}`}
                                >
                                    <span>{server.ip}</span>
                                    {copiedIp ? (
                                        <Check className="h-3 w-3 text-emerald-500" aria-hidden="true" />
                                    ) : (
                                        <Copy className="h-3 w-3 opacity-60" aria-hidden="true" />
                                    )}
                                </button>
                            )}
                            <span className="font-medium text-foreground transition-colors group-hover:text-sky-500">
                                Manage →
                            </span>
                        </div>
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
                {server.consoleAvailable && <ContextMenuItem disabled={isSuspended} onSelect={openConsole}>
                    <Terminal className="h-3.5 w-3.5" />
                    Open Console
                </ContextMenuItem>}
                <ContextMenuItem disabled={!server.ip} onSelect={copyIpv4}>
                    <Copy className="h-3.5 w-3.5" />
                    Copy IPv4
                </ContextMenuItem>
            </ContextMenuContent>
        </ContextMenu>
    );
}

export default ServerCard;
