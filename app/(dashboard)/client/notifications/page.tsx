"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { Bell, BellOff, Check, CheckCheck, Trash2 } from "lucide-react";
import { Card, CardContent } from "@/app/components/ui/card";
import { Button } from "@/app/components/ui/button";
import { StatusBadge } from "@/app/components/ui/badge";
import { EmptyState, StatusDot, type StatusDotProps } from "@/app/components/ui/primitives";
import { useNotifications, type NotificationType } from "@/app/contexts/NotificationContext";
import { cn } from "@/app/components/ui/cn";

type FilterValue = "all" | "unread" | NotificationType;

const TYPE_META: Record<
    NotificationType,
    { dotTone: StatusDotProps["tone"]; badgeTone: "success" | "danger" | "info" | "warning"; label: string }
> = {
    success: { dotTone: "running", badgeTone: "success", label: "Success" },
    error: { dotTone: "stopped", badgeTone: "danger", label: "Error" },
    info: { dotTone: "info", badgeTone: "info", label: "Info" },
    warning: { dotTone: "warning", badgeTone: "warning", label: "Warning" },
};

const FILTER_OPTIONS: { value: FilterValue; label: string }[] = [
    { value: "all", label: "All" },
    { value: "unread", label: "Unread" },
    { value: "success", label: "Success" },
    { value: "warning", label: "Warning" },
    { value: "error", label: "Error" },
    { value: "info", label: "Info" },
];

function timeLabel(d: Date): string {
    const diff = Date.now() - d.getTime();
    if (diff < 60_000) return "just now";
    if (diff < 3600_000) return `${Math.floor(diff / 60_000)}m ago`;
    if (diff < 86400_000) return `${Math.floor(diff / 3600_000)}h ago`;
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export default function NotificationsPage() {
    const { notifications, unreadCount, markAsRead, markAllAsRead, clearAll } = useNotifications();
    const [filter, setFilter] = useState<FilterValue>("all");

    const filteredNotifications = useMemo(() => {
        if (filter === "all") return notifications;
        if (filter === "unread") return notifications.filter((n) => !n.read);
        return notifications.filter((n) => n.type === filter);
    }, [notifications, filter]);

    return (
        <div className="mx-auto max-w-4xl space-y-5 pb-20 md:pb-10">
            {/* Page Header */}
            <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <div className="flex items-center gap-2.5">
                        <Bell className="h-5 w-5 text-primary" aria-hidden="true" />
                        <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                            Notifications
                        </h1>
                    </div>
                    <p className="mt-1 text-[13px] tabular-nums text-muted-foreground">
                        {unreadCount > 0
                            ? `${unreadCount} unread · ${notifications.length} total`
                            : `${notifications.length} notification${notifications.length === 1 ? "" : "s"}`}
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Button
                        size="sm"
                        variant="secondary"
                        disabled={unreadCount === 0}
                        onClick={markAllAsRead}
                    >
                        <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        Mark all read
                    </Button>
                    <Button
                        size="sm"
                        variant="danger"
                        disabled={notifications.length === 0}
                        onClick={clearAll}
                    >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Clear all
                    </Button>
                </div>
            </div>

            {/* Filter Pills */}
            {notifications.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filter notifications">
                    {FILTER_OPTIONS.map((opt) => {
                        const isActive = filter === opt.value;
                        const count =
                            opt.value === "all"
                                ? notifications.length
                                : opt.value === "unread"
                                  ? unreadCount
                                  : notifications.filter((n) => n.type === opt.value).length;

                        return (
                            <button
                                key={opt.value}
                                type="button"
                                role="tab"
                                aria-selected={isActive}
                                onClick={() => setFilter(opt.value)}
                                className={cn(
                                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                                    isActive
                                        ? "border-primary/30 bg-primary-soft text-primary"
                                        : "border-border bg-surface text-muted-foreground hover:bg-surface-hover hover:text-foreground",
                                )}
                            >
                                <span>{opt.label}</span>
                                <span
                                    className={cn(
                                        "tabular-nums text-[11px]",
                                        isActive ? "text-primary" : "text-subtle-foreground",
                                    )}
                                >
                                    {count}
                                </span>
                            </button>
                        );
                    })}
                </div>
            )}

            {/* Feed or Empty State */}
            {notifications.length === 0 ? (
                <EmptyState
                    icon={<BellOff className="h-5 w-5" />}
                    title="All caught up"
                    description="Notifications about your servers, power actions, and account activity will appear here."
                />
            ) : filteredNotifications.length === 0 ? (
                <EmptyState
                    icon={<BellOff className="h-5 w-5" />}
                    title="No matching notifications"
                    description={`There are no ${filter} notifications right now.`}
                    action={
                        <Button size="sm" variant="secondary" onClick={() => setFilter("all")}>
                            Show all notifications
                        </Button>
                    }
                />
            ) : (
                <Card className="overflow-hidden">
                    <CardContent className="p-0">
                        <ul className="divide-y divide-border">
                            {filteredNotifications.map((n) => {
                                const meta = TYPE_META[n.type];
                                return (
                                    <li
                                        key={n.id}
                                        className={cn(
                                            "flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-surface-hover",
                                            !n.read && "border-l-2 border-l-primary bg-primary-soft",
                                        )}
                                    >
                                        <span className="mt-1.5 shrink-0">
                                            <StatusDot tone={meta.dotTone} pulse={!n.read} label={meta.label} />
                                        </span>

                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <p className="text-[13px] font-semibold text-foreground">{n.title}</p>
                                                {!n.read && <StatusBadge label="New" tone={meta.badgeTone} />}
                                            </div>
                                            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                                                {n.serverName ? (
                                                    <>
                                                        <Link
                                                            href={`/client/servers/${n.serverId}`}
                                                            className="font-medium text-primary hover:underline"
                                                        >
                                                            {n.serverName}
                                                        </Link>
                                                        {" · "}
                                                    </>
                                                ) : null}
                                                {n.message}
                                            </p>
                                            <p className="mt-1 text-[11px] tabular-nums text-subtle-foreground">
                                                {timeLabel(n.timestamp)}
                                            </p>
                                        </div>

                                        {!n.read && (
                                            <Button
                                                size="sm"
                                                variant="ghost"
                                                onClick={() => markAsRead(n.id)}
                                                aria-label={`Mark "${n.title}" as read`}
                                                title="Mark as read"
                                            >
                                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                                <span className="hidden sm:inline">Mark read</span>
                                            </Button>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    </CardContent>
                </Card>
            )}
        </div>
    );
}
