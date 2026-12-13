"use client";

import { useNotifications } from "@/app/contexts/NotificationContext";
import { Bell, CheckCheck } from "lucide-react";
import { Panel, PanelHeader, PanelTitle, StatusDot } from "@/app/components/ui/primitives";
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
 * CompactNotificationsPanel — rendered on empty dashboard state IF there are notifications.
 * If empty, returns null.
 */
export function CompactNotificationsPanel() {
    const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();

    if (notifications.length === 0) {
        return null;
    }

    return (
        <Panel flush>
            <PanelHeader>
                <div className="flex items-center gap-2">
                    <Bell className="h-3.5 w-3.5 text-subtle-foreground" aria-hidden="true" />
                    <PanelTitle>Notifications</PanelTitle>
                    {unreadCount > 0 && (
                        <span className="rounded-full bg-primary-soft px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-primary">
                            {unreadCount}
                        </span>
                    )}
                </div>
                {unreadCount > 0 && (
                    <button
                        type="button"
                        onClick={markAllAsRead}
                        className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground"
                        aria-label="Mark all notifications as read"
                    >
                        <CheckCheck className="h-3 w-3" aria-hidden="true" />
                        Mark all read
                    </button>
                )}
            </PanelHeader>

            <div className="max-h-[240px] divide-y divide-border overflow-y-auto">
                {notifications.slice(0, 5).map((n) => (
                    <button
                        key={n.id}
                        type="button"
                        onClick={() => { if (!n.read) markAsRead(n.id); }}
                        className="flex w-full items-start gap-2.5 px-4 py-2.5 text-left transition-colors duration-150 hover:bg-surface-hover"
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
        </Panel>
    );
}

/**
 * NotificationsCard — legacy stub kept so existing imports don't break.
 * Returns null when empty.
 */
export function NotificationsCard() {
    return <CompactNotificationsPanel />;
}

export default NotificationsCard;
