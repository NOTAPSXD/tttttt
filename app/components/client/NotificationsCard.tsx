"use client";

import { useNotifications } from "@/app/contexts/NotificationContext";
import { BellIcon, CheckIcon } from "@/app/components/icons/AdminIcons";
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
        <div className="ch-panel-depth flex flex-col justify-between rounded-xl p-5">
            <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                    <span className="ch-panel-icon shrink-0">
                        <BellIcon size={18} aria-hidden="true" />
                    </span>
                    <h2 className="truncate text-[17px] font-medium tracking-tight text-foreground">
                        Notifications
                    </h2>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    {unreadCount > 0 && (
                        <button
                            type="button"
                            onClick={markAllAsRead}
                            className="ch-btn-3d ch-btn-3d-sm"
                            aria-label="Mark all notifications as read"
                        >
                            Mark all read
                        </button>
                    )}
                    <span className="ch-pill ch-pill-accent ch-pill-no-dot tabular-nums">
                        {unreadCount}
                    </span>
                </div>
            </div>

            {notifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                    <span
                        className="mb-2.5 grid h-11 w-11 place-items-center rounded-full border border-border bg-surface-sunken text-status-running/70"
                        aria-hidden="true"
                    >
                        <CheckIcon size={20} />
                    </span>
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
