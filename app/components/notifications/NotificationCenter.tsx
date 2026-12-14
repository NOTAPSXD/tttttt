"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { useNotifications } from "@/app/contexts/NotificationContext";
import { timeAgo } from "@/lib/clientserver";
import { cn } from "@/app/components/ui/cn";

function statusDotClass(type?: string): string {
    switch (type) {
        case "success":
            return "bg-status-running";
        case "error":
            return "bg-status-stopped";
        case "warning":
            return "bg-status-pending";
        case "info":
            return "bg-primary";
        default:
            return "bg-subtle-foreground";
    }
}

export default function NotificationCenter() {
    const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) return;
        const handler = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) {
                setOpen(false);
            }
        };
        document.addEventListener("mousedown", handler);
        return () => document.removeEventListener("mousedown", handler);
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const handler = (e: KeyboardEvent) => {
            if (e.key === "Escape") setOpen(false);
        };
        document.addEventListener("keydown", handler);
        return () => document.removeEventListener("keydown", handler);
    }, [open]);

    const badge = unreadCount > 9 ? "9+" : unreadCount > 0 ? String(unreadCount) : null;

    return (
        <div ref={ref} className="relative">
            <button
                type="button"
                onClick={() => setOpen((prev) => !prev)}
                className={cn(
                    "relative flex h-8 w-8 items-center justify-center rounded-sm border border-border bg-surface-sunken text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                    open && "border-border-strong bg-surface-hover text-foreground"
                )}
                aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`}
                aria-expanded={open}
                aria-haspopup="dialog"
            >
                <Bell className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                {badge && (
                    <span
                        className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-bold leading-none text-primary-foreground tabular-nums"
                        aria-hidden="true"
                    >
                        {badge}
                    </span>
                )}
            </button>

            {open && (
                <div
                    className="absolute right-0 top-full z-50 mt-2 w-[340px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-md border border-border-strong bg-surface-elevated shadow-lg"
                    role="dialog"
                    aria-label="Notifications list"
                >
                    {/* Header */}
                    <div className="flex items-center justify-between border-b border-border px-4 py-3">
                        <div className="flex items-center gap-2">
                            <span className="text-[13px] font-semibold text-foreground">
                                Notifications
                            </span>
                            {unreadCount > 0 && (
                                <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[10px] font-semibold text-primary tabular-nums">
                                    {unreadCount} unread
                                </span>
                            )}
                        </div>
                        {unreadCount > 0 && (
                            <button
                                type="button"
                                onClick={markAllAsRead}
                                className="flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                aria-label="Mark all notifications as read"
                            >
                                <CheckCheck className="h-3 w-3" aria-hidden="true" />
                                Mark all read
                            </button>
                        )}
                    </div>

                    {/* Notification Items */}
                    <div className="max-h-[320px] divide-y divide-border overflow-y-auto">
                        {notifications.length === 0 ? (
                            <div className="flex flex-col items-center justify-center gap-2 px-4 py-8 text-center">
                                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-sunken text-subtle-foreground">
                                    <Bell className="h-4 w-4" aria-hidden="true" />
                                </div>
                                <p className="text-xs font-medium text-foreground">All caught up</p>
                                <p className="text-[11px] text-subtle-foreground">
                                    No notifications to show right now.
                                </p>
                            </div>
                        ) : (
                            notifications.slice(0, 20).map((n) => (
                                <button
                                    key={n.id}
                                    type="button"
                                    onClick={() => {
                                        if (!n.read) markAsRead(n.id);
                                    }}
                                    className={cn(
                                        "flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-hover",
                                        !n.read && "bg-primary-soft/30"
                                    )}
                                >
                                    <span
                                        className={cn(
                                            "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                                            statusDotClass(n.type)
                                        )}
                                        aria-hidden="true"
                                    />
                                    <div className="min-w-0 flex-1">
                                        <p
                                            className={cn(
                                                "truncate text-xs leading-tight",
                                                n.read
                                                    ? "font-normal text-muted-foreground"
                                                    : "font-semibold text-foreground"
                                            )}
                                        >
                                            {n.title}
                                        </p>
                                        <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
                                            {n.message}
                                        </p>
                                    </div>
                                    <div className="flex shrink-0 flex-col items-end gap-1.5 pt-0.5">
                                        <span className="text-[10px] text-subtle-foreground tabular-nums">
                                            {timeAgo(
                                                n.timestamp instanceof Date
                                                    ? n.timestamp.toISOString()
                                                    : n.timestamp
                                            )}
                                        </span>
                                        {!n.read && (
                                            <span
                                                className="h-1.5 w-1.5 rounded-full bg-primary"
                                                aria-label="Unread"
                                            />
                                        )}
                                    </div>
                                </button>
                            ))
                        )}
                    </div>

                    {/* Footer */}
                    <div className="border-t border-border bg-surface-sunken px-4 py-2 text-center">
                        <Link
                            href="/client/notifications"
                            onClick={() => setOpen(false)}
                            className="text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
                        >
                            View all notifications
                        </Link>
                    </div>
                </div>
            )}
        </div>
    );
}
