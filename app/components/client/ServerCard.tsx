"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import { toast } from "sonner";
import {
    ArrowUpRightIcon,
    BookmarkIcon,
    CheckIcon,
    CopyIcon,
    CpuIcon,
    MemoryIcon,
    PlayIcon,
    RefreshIcon,
    StopIcon,
    TerminalIcon,
} from "@/app/components/icons/AdminIcons";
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

type PillTone = "ok" | "warn" | "err" | "idle";

const PILL_TONE: Record<PillTone, string> = {
    ok: "ch-pill-ok",
    warn: "ch-pill-warn",
    err: "ch-pill-err",
    idle: "ch-pill-idle",
};

export function ServerCardSkeleton({ variant = "compact" }: { variant?: "compact" | "list" }) {
    return (
        <div
            className={cn(
                "ch-panel-depth rounded-xl p-4",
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
    const verifying = server.status === "VERIFYING";
    const isSuspended = server.suspended || server.status === "SUSPENDED";

    const statusText = verifying
        ? "Verifying"
        : server.status === "UNKNOWN"
          ? "Unavailable"
          : isRunning
            ? "Running"
            : isStopped
              ? "Stopped"
              : isSuspended
                ? "Suspended"
                : "Pending";

    const statusTone: PillTone = verifying
        ? "warn"
        : server.status === "UNKNOWN"
          ? "idle"
          : isRunning
            ? "ok"
            : isStopped
              ? "err"
              : isSuspended
                ? "idle"
                : "warn";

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
        if (verifying) return;
        router.push(href);
    };

    if (verifying)
        return (
            <div className="ch-panel-depth rounded-xl p-5">
                <h3 className="truncate font-semibold">{server.name}</h3>
                <p className="mt-4 flex items-center gap-2 text-sm text-amber-600 dark:text-amber-400">
                    <span className="ch-pill ch-pill-warn">Verifying</span>
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                    Controls are paused while we check this server.
                </p>
            </div>
        );

    return (
        <ContextMenu>
            <ContextMenuTrigger asChild>
                <div
                    role="link"
                    tabIndex={0}
                    onClick={handleCardClick}
                    onKeyDown={(e) => {
                        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                            e.preventDefault();
                            handleCardClick();
                        }
                    }}
                    className="ch-panel-depth instance-card group relative flex h-full min-w-0 cursor-pointer flex-col rounded-xl p-4 outline-none focus-visible:ring-2 focus-visible:ring-primary sm:p-5"
                >
                    {/* ── Identity row ── */}
                    <div className="flex items-start gap-3">
                        <span className="ch-panel-icon shrink-0">
                            <OsIcon os={server.os.icon} size={20} />
                        </span>
                        <div className="min-w-0 flex-1">
                            <h3
                                title={server.name}
                                className="truncate text-[15px] font-semibold tracking-tight text-foreground"
                            >
                                {server.name}
                            </h3>
                            <p title={subtitle} className="mt-0.5 truncate text-xs text-muted-foreground">
                                {subtitle || "Cloud VPS"}
                            </p>
                        </div>

                        {onBookmark && (
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    onBookmark(server.id, !server.bookmarked);
                                }}
                                className={cn(
                                    "flex size-7 shrink-0 items-center justify-center rounded-md border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                                    server.bookmarked
                                        ? "border-border-strong bg-surface-sunken text-[color:var(--ch-accent)]"
                                        : "border-transparent text-subtle-foreground opacity-70 hover:bg-surface-hover hover:text-foreground group-hover:opacity-100",
                                )}
                                aria-label={server.bookmarked ? "Remove bookmark" : "Bookmark this server"}
                                title={server.bookmarked ? "Remove bookmark" : "Bookmark server"}
                            >
                                <BookmarkIcon
                                    size={14}
                                    style={{ fill: server.bookmarked ? "currentColor" : "none" }}
                                    aria-hidden="true"
                                />
                            </button>
                        )}
                    </div>

                    {/* ── Live meters ── */}
                    <div className="my-5 grid grid-cols-2 gap-x-4 gap-y-3">
                        {[
                            {
                                label: "CPU",
                                value: server.state?.cpuPct,
                                color: "bg-sky-500",
                                icon: <CpuIcon size={13} aria-hidden="true" />,
                            },
                            {
                                label: "Memory",
                                value: server.state?.memPct,
                                color: "bg-teal-500",
                                icon: <MemoryIcon size={13} aria-hidden="true" />,
                            },
                        ].map(({ label, value, color, icon }) => (
                            <div key={label} className="min-w-0">
                                <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                                    <span className="flex items-center gap-1.5 truncate">
                                        {icon}
                                        {label}
                                    </span>
                                    <span className="ch-readout shrink-0 text-foreground">
                                        {value == null ? "—" : Math.round(value) + "%"}
                                    </span>
                                </div>
                                <div className="ch-meter mt-1.5">
                                    {value != null && (
                                        <span
                                            className={color}
                                            style={{ width: Math.min(100, value) + "%" }}
                                        />
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* ── Footer ── */}
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3.5">
                        <span className={cn("ch-pill", PILL_TONE[statusTone])}>
                            {statusText}
                        </span>

                        <div className="flex min-w-0 items-center gap-2">
                            {server.ip && (
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        copyIpv4();
                                    }}
                                    className="ch-readout-chip hover:border-border-strong hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                    title="Copy IPv4"
                                    aria-label={`Copy IPv4 ${server.ip}`}
                                >
                                    <span className="truncate">{server.ip}</span>
                                    {copiedIp ? (
                                        <CheckIcon
                                            size={12}
                                            className="shrink-0 text-status-running"
                                            aria-hidden="true"
                                        />
                                    ) : (
                                        <CopyIcon size={12} className="shrink-0 opacity-70" aria-hidden="true" />
                                    )}
                                </button>
                            )}
                            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[color:var(--ch-accent)]">
                                Manage
                                <ArrowUpRightIcon
                                    size={13}
                                    className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                                    aria-hidden="true"
                                />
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
                    <PlayIcon size={13} className="text-status-running" aria-hidden="true" />
                    Start
                </ContextMenuItem>
                <ContextMenuItem
                    disabled={Boolean(pendingAction) || isSuspended || !isRunning}
                    onSelect={() => runPower("restart", "Restart")}
                >
                    <RefreshIcon size={13} aria-hidden="true" />
                    Restart
                </ContextMenuItem>
                <ContextMenuItem
                    variant="destructive"
                    disabled={Boolean(pendingAction) || isSuspended || !isRunning}
                    onSelect={() => runPower("shutdown", "Stop")}
                >
                    <StopIcon size={13} aria-hidden="true" />
                    Stop
                </ContextMenuItem>
                <ContextMenuSeparator />
                {server.consoleAvailable && (
                    <ContextMenuItem disabled={isSuspended} onSelect={openConsole}>
                        <TerminalIcon size={13} aria-hidden="true" />
                        Open Console
                    </ContextMenuItem>
                )}
                <ContextMenuItem disabled={!server.ip} onSelect={copyIpv4}>
                    <CopyIcon size={13} aria-hidden="true" />
                    Copy IPv4
                </ContextMenuItem>
            </ContextMenuContent>
        </ContextMenu>
    );
}

export default ServerCard;
