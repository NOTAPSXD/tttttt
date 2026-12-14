"use client";

import { useNotifications } from "@/app/contexts/NotificationContext";
import { CheckCheck } from "lucide-react";
import { StatusDot } from "@/app/components/ui/primitives";
import { timeAgo, ServerTone } from "@/lib/clientserver";
import NotificationCenter from "@/app/components/notifications/NotificationCenter";

export { NotificationCenter as NotificationBell };

function typeTone(type?: string): ServerTone {
    switch (type) {
        case "success": return "success";
        case "error":   return "danger";
        case "warning": return "warning";
        case "info":    return "info";
        default:        return "muted";
    }
}

/**
 * CompactNotificationsPanel — VirtFusion-style Notifications card.
 * Always renders with unread count badge and centered empty state when no unread notifications exist.
 */
export function CompactNotificationsPanel() {
    const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();

    return (
        <div className="flex flex-col justify-between rounded-lg border border-border bg-surface p-5">
            <div className="flex items-center justify-between gap-3">
                <h2 className="text-[17px] font-medium tracking-tight text-foreground">
                    Notifications
                </h2>
                <div className="flex items-center gap-2">
                    {unreadCount > 0 && (
                        <button
                            type="button"
                            onClick={markAllAsRead}
                            className="text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
                            aria-label="Mark all notifications as read"
                        >
                            Mark all read
                        </button>
                    )}
                    <span className="inline-flex min-w-[28px] items-center justify-center rounded bg-emerald-500/10 px-2 py-1 text-xs font-semibold tabular-nums text-emerald-600 dark:bg-[#0a292a] dark:text-[#14b8a6]">
                        {unreadCount}
                    </span>
                </div>
            </div>

            {notifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                    <CheckCheck
                        className="mb-2.5 h-11 w-11 text-emerald-600/60 dark:text-[#0f5e59]"
                        strokeWidth={2}
                        aria-hidden="true"
                    />
                    <p className="text-sm text-muted-foreground">
                        No unread notifications
                    </p>
                </div>
            ) : (
                <div className="mt-4 max-h-[200px] divide-y divide-border overflow-y-auto">
                    {notifications.slice(0, 5).map((n) => (
                        <button
                            key={n.id}
                            type="button"
                            onClick={() => { if (!n.read) markAsRead(n.id); }}
                            className="flex w-full items-start gap-2.5 py-2.5 text-left transition-colors duration-150 hover:bg-surface-hover"
                        >
                            <span className="mt-1 shrink-0">
                                <StatusDot tone={typeTone(n.type)} />
                            </span>
                            <div className="min-w-0 flex-1">
                                <p className={`truncate text-xs ${n.read ? "text-muted-foreground" : "font-medium text-foreground"}`}>
                                    {n.title}
                                </p>
                                <p className="line-clamp-1 text-[11px] text-muted-foreground">
                                    {n.message}
                                </p>
                            </div>
                            <span className="shrink-0 text-[10px] tabular-nums text-subtle-foreground">
                                {timeAgo(n.timestamp instanceof Date ? n.timestamp.toISOString() : n.timestamp)}
                            </span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

export function NotificationsCard() {
    return <CompactNotificationsPanel />;
}

export default NotificationsCard;
