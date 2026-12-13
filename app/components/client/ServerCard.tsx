"use client";

import Link from "next/link";
import { Bookmark, ArrowUpRight, Copy, Check, Cpu, MemoryStick } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { StatusBadge } from "@/app/components/ui/badge";
import { ResourceBar } from "@/app/components/ui/progress";
import { Skeleton } from "@/app/components/ui/skeleton";
import OsIcon from "@/app/components/client/OsIcon";
import { ClientServer, formatGib } from "@/lib/clientserver";
import { cn } from "@/app/components/ui/cn";

interface ServerCardProps {
    server: ClientServer;
    variant?: "compact" | "list";
    onBookmark?: (id: string, bookmarked: boolean) => void;
}

export function ServerCardSkeleton({ variant = "compact" }: { variant?: "compact" | "list" }) {
    return (
        <div
            className="rounded-md border border-border bg-surface p-4"
            aria-hidden="true"
        >
            <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                    <Skeleton className="h-9 w-9 rounded-sm" />
                    <div className="space-y-1.5">
                        <Skeleton className="h-3.5 w-28" />
                        <Skeleton className="h-2.5 w-20" />
                    </div>
                </div>
                <Skeleton className="h-5 w-16 rounded-full" />
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
                <Skeleton className="h-6 w-28 rounded-sm" />
                <Skeleton className="h-4 w-20" />
            </div>
            {variant === "list" && (
                <div className="mt-3 flex items-center justify-between pt-1">
                    <Skeleton className="h-2 w-24 rounded-full" />
                    <Skeleton className="h-4 w-14" />
                </div>
            )}
        </div>
    );
}

export function ServerCard({ server, onBookmark }: ServerCardProps) {
    const [copied, setCopied] = useState(false);
    const ip   = server.ip || "-";
    const href = `/client/servers/${server.id}`;

    const realMem = server.state?.memUsedMb ?? 0;
    const memPct  = server.memoryTotalMb > 0 ? Math.min(100, Math.round((realMem / server.memoryTotalMb) * 100)) : 0;
    const memColor = memPct >= 90 ? "stopped" : memPct >= 70 ? "pending" : "primary";

    const copyIp = async (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (!server.ip) return;
        try {
            await navigator.clipboard.writeText(server.ip);
            setCopied(true);
            toast.success("IP address copied", { description: server.ip });
            setTimeout(() => setCopied(false), 1500);
        } catch {
            toast.error("Could not copy IP address");
        }
    };

    const displayStatus =
        server.status === "RUNNING" ? "Running" :
        server.status === "STOPPED" || server.status === "OFFLINE" ? "Stopped" :
        server.status === "SUSPENDED" ? "Suspended" : "Provisioning";

    const statusTone =
        displayStatus === "Running" ? "running" :
        displayStatus === "Stopped" ? "stopped" :
        displayStatus === "Suspended" ? "suspended" : "pending";

    return (
        <div className="group relative flex flex-col justify-between rounded-md border border-border bg-surface p-4 transition-colors duration-150 hover:border-border-strong">
            {/* Top row: OS Icon + Name + Location + StatusBadge */}
            <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                    <OsIcon os={server.os.icon} />
                    <div className="min-w-0">
                        <Link
                            href={href}
                            className="block truncate rounded-sm text-sm font-semibold text-foreground transition-colors duration-150 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                            {server.name}
                        </Link>
                        <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                            <span>{server.locationFlag}</span>
                            <span className="truncate">{server.location}</span>
                            {server.cpuCores > 0 && (
                                <>
                                    <span className="text-border-strong">·</span>
                                    <span className="tabular-nums">{server.cpuCores} vCPU</span>
                                </>
                            )}
                        </p>
                    </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                    {onBookmark && (
                        <button
                            type="button"
                            onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                onBookmark(server.id, !server.bookmarked);
                            }}
                            className={cn(
                                "flex h-7 w-7 items-center justify-center rounded-sm border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                                server.bookmarked
                                    ? "border-primary/30 bg-primary-soft text-primary"
                                    : "border-border bg-transparent text-muted-foreground hover:bg-surface-hover hover:text-foreground",
                            )}
                            aria-label={server.bookmarked ? "Remove bookmark" : "Bookmark this server"}
                        >
                            <Bookmark
                                className="h-3 w-3"
                                style={{ fill: server.bookmarked ? "currentColor" : "none" }}
                            />
                        </button>
                    )}

                    <StatusBadge
                        label={displayStatus}
                        tone={statusTone}
                        pulse={displayStatus === "Provisioning"}
                    />
                </div>
            </div>

            {/* Middle: Copyable Mono IPv4 + Compute Specs */}
            <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-border pt-3">
                <button
                    type="button"
                    onClick={copyIp}
                    disabled={!server.ip}
                    className="inline-flex min-h-[28px] items-center gap-2 rounded-sm border border-border bg-surface-sunken px-2.5 py-1 font-mono text-xs tabular-nums text-foreground transition-colors duration-150 hover:border-border-strong hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:pointer-events-none disabled:opacity-60"
                    aria-label={`Copy server IP address: ${ip}`}
                >
                    <span>{ip}</span>
                    {server.ip && (
                        copied ? (
                            <Check className="h-3 w-3 text-status-running" aria-hidden="true" />
                        ) : (
                            <Copy className="h-3 w-3 text-subtle-foreground" aria-hidden="true" />
                        )
                    )}
                </button>

                <div className="flex items-center gap-3 text-[11px] tabular-nums text-muted-foreground">
                    <span className="flex items-center gap-1">
                        <Cpu className="h-3 w-3 text-subtle-foreground" aria-hidden="true" />
                        {server.cpuCores > 0 ? `${server.cpuCores} vCPU` : "-"}
                    </span>
                    <span className="flex items-center gap-1">
                        <MemoryStick className="h-3 w-3 text-subtle-foreground" aria-hidden="true" />
                        {server.memoryTotalMb > 0 ? formatGib(server.memoryTotalMb / 1024, 0) : "-"}
                    </span>
                </div>
            </div>

            {/* Footer: RAM Meter + Manage Link */}
            <div className="mt-3 flex items-center justify-between gap-3 pt-1">
                {realMem > 0 && server.memoryTotalMb > 0 ? (
                    <div className="flex min-w-0 flex-1 items-center gap-2 text-[11px] text-muted-foreground">
                        <span className="shrink-0">RAM</span>
                        <ResourceBar
                            value={memPct}
                            max={100}
                            color={memColor}
                            height="sm"
                            className="max-w-[96px]"
                        />
                        <span className="font-mono tabular-nums text-foreground">{memPct}%</span>
                    </div>
                ) : (
                    <div />
                )}

                <Link
                    href={href}
                    className="ml-auto inline-flex items-center gap-1 rounded-sm px-1.5 py-1 text-xs font-medium text-primary transition-colors duration-150 hover:text-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                    <span>Manage</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
            </div>
        </div>
    );
}

export default ServerCard;
