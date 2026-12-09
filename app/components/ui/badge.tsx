import React from "react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

export type CrateStatusTone = "online" | "offline" | "provisioning" | "suspended" | "muted" | "warning";

const toneClasses: Record<CrateStatusTone, string> = {
    online:       "bg-[var(--success-tint)] text-[var(--status-success)] border-[var(--status-success)]",
    offline:      "bg-[var(--danger-tint)] text-[var(--status-danger)] border-[var(--status-danger)]",
    suspended:    "bg-[var(--warning-tint)] text-[var(--status-warning)] border-[var(--status-warning)]",
    provisioning: "bg-[var(--info-tint)] text-[var(--status-info)] border-[var(--status-info)]",
    warning:      "bg-[var(--warning-tint)] text-[var(--status-warning)] border-[var(--status-warning)]",
    muted:        "bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-default)]",
};

const dotClasses: Record<CrateStatusTone, string> = {
    online:       "bg-[var(--status-success)]",
    offline:      "bg-[var(--status-danger)]",
    suspended:    "bg-[var(--status-warning)]",
    provisioning: "bg-[var(--status-info)]",
    warning:      "bg-[var(--status-warning)]",
    muted:        "bg-[var(--text-muted)]",
};

export function Badge({
    className,
    children,
}: React.HTMLAttributes<HTMLSpanElement>) {
    return (
        <span
            className={cn(
                "inline-flex items-center gap-1.5 rounded-[4px] border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.05em]",
                toneClasses.muted,
                className,
            )}
        >
            {children}
        </span>
    );
}

/**
 * Standard StatusBadge for CrateHost internal statuses:
 * Online, Offline, Provisioning, Suspended (plus generic muted/warning fallback)
 */
export function StatusBadge({
    label,
    tone = "muted",
    className,
}: {
    label: string;
    tone?: CrateStatusTone | "success" | "danger" | "info";
    pulse?: boolean;
    className?: string;
}) {
    // Normalization from legacy tones to CrateStatusTone
    let normalizedTone: CrateStatusTone = "muted";
    if (tone === "online" || tone === "success") normalizedTone = "online";
    else if (tone === "offline" || tone === "danger") normalizedTone = "offline";
    else if (tone === "provisioning" || tone === "info") normalizedTone = "provisioning";
    else if (tone === "suspended" || tone === "warning") normalizedTone = "suspended";

    return (
        <span
            className={cn(
                "inline-flex select-none items-center gap-1.5 rounded-[4px] border px-2 py-0.5 text-[12px] font-medium",
                toneClasses[normalizedTone],
                className,
            )}
        >
            <span
                className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dotClasses[normalizedTone])}
                aria-hidden="true"
            />
            <span>{label}</span>
        </span>
    );
}

export default StatusBadge;
