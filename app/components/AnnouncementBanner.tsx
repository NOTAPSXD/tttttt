"use client";

import { useEffect, useState } from "react";
import { AlertOctagon, AlertTriangle, Info, X } from "lucide-react";
import { cn } from "@/app/components/ui/cn";

export interface AnnouncementItem {
    id: string;
    title?: string;
    message: string;
    type?: "info" | "warning" | "critical" | "error";
    severity?: "info" | "warning" | "critical" | "error";
}

const DISMISSED_KEY = "cratehost_dismissed_announcements";

function readDismissed(): string[] {
    try {
        const raw = window.localStorage.getItem(DISMISSED_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
    } catch {
        return [];
    }
}

function saveDismissed(ids: string[]) {
    try {
        window.localStorage.setItem(DISMISSED_KEY, JSON.stringify(ids.slice(-50)));
    } catch {
        // Ignore storage access errors
    }
}

function normalizeAnnouncements(payload: unknown): AnnouncementItem[] {
    const rawList = Array.isArray(payload)
        ? payload
        : payload && typeof payload === "object" && Array.isArray((payload as { announcements?: unknown[] }).announcements)
          ? (payload as { announcements: unknown[] }).announcements
          : [];

    return rawList
        .map((item): AnnouncementItem | null => {
            if (!item || typeof item !== "object") return null;
            const rec = item as Record<string, unknown>;
            const id = String(rec._id ?? rec.id ?? "");
            const message = String(rec.message ?? rec.content ?? rec.body ?? rec.title ?? "").trim();
            if (!id || !message) return null;
            const rawType = String(rec.severity ?? rec.type ?? "info").toLowerCase();
            const type: AnnouncementItem["type"] =
                rawType === "critical" || rawType === "error"
                    ? "critical"
                    : rawType === "warning"
                      ? "warning"
                      : "info";
            return {
                id,
                title: typeof rec.title === "string" && rec.title !== message ? rec.title : undefined,
                message,
                type,
            };
        })
        .filter((x): x is AnnouncementItem => x !== null);
}

export default function AnnouncementBanner() {
    const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
    const [dismissed, setDismissed] = useState<string[]>([]);

    useEffect(() => {
        setDismissed(readDismissed());

        let active = true;
        const controller = new AbortController();

        fetch("/api/announcements", { signal: controller.signal })
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
                if (!active || !data) return;
                setAnnouncements(normalizeAnnouncements(data));
            })
            .catch(() => {
                // Gracefully ignore 404/network errors when announcements API is unavailable
            });

        return () => {
            active = false;
            controller.abort();
        };
    }, []);

    const visible = announcements.filter((a) => !dismissed.includes(a.id));
    if (visible.length === 0) return null;

    const handleDismiss = (id: string) => {
        const next = [...dismissed, id];
        setDismissed(next);
        saveDismissed(next);
    };

    return (
        <div className="flex flex-col border-b border-border" role="region" aria-label="System announcements">
            {visible.map((item) => {
                const variant = item.type ?? "info";
                const Icon =
                    variant === "critical"
                        ? AlertOctagon
                        : variant === "warning"
                          ? AlertTriangle
                          : Info;

                return (
                    <div
                        key={item.id}
                        className={cn(
                            "flex items-center justify-between gap-3 px-4 py-2 text-xs sm:px-6",
                            variant === "critical" &&
                                "bg-status-stopped-bg text-foreground border-b border-status-stopped/20 last:border-b-0",
                            variant === "warning" &&
                                "bg-status-pending-bg text-foreground border-b border-status-pending/20 last:border-b-0",
                            variant === "info" &&
                                "bg-primary-soft/60 text-foreground border-b border-primary/15 last:border-b-0"
                        )}
                    >
                        <div className="flex min-w-0 items-center gap-2.5">
                            <Icon
                                className={cn(
                                    "h-4 w-4 shrink-0",
                                    variant === "critical" && "text-status-stopped",
                                    variant === "warning" && "text-status-pending",
                                    variant === "info" && "text-primary"
                                )}
                                aria-hidden="true"
                            />
                            <p className="min-w-0 truncate leading-relaxed">
                                {item.title && (
                                    <span className="mr-1.5 font-semibold">{item.title}:</span>
                                )}
                                <span className="text-foreground/90">{item.message}</span>
                            </p>
                        </div>

                        <button
                            type="button"
                            onClick={() => handleDismiss(item.id)}
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            aria-label="Dismiss announcement"
                        >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                    </div>
                );
            })}
        </div>
    );
}
