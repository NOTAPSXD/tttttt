"use client";

import Link from "next/link";
import { Bookmark } from "lucide-react";
import { Skeleton } from "@/app/components/ui/skeleton";
import OsIcon from "@/app/components/client/OsIcon";
import { ClientServer } from "@/lib/clientserver";
import { cn } from "@/app/components/ui/cn";

interface ServerCardProps {
    server: ClientServer;
    variant?: "compact" | "list";
    onBookmark?: (id: string, bookmarked: boolean) => void;
}

export function ServerCardSkeleton({ variant = "compact" }: { variant?: "compact" | "list" }) {
    return (
        <div
            className="rounded-lg border border-border bg-surface p-5"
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

export function ServerCard({ server, onBookmark }: ServerCardProps) {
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
        <div className="flex flex-col justify-between rounded-lg border border-border bg-surface p-5 transition-colors duration-150 hover:border-border-strong">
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
    );
}

export default ServerCard;
