import React from "react";
import { cn } from "@/app/components/ui/cn";

export type CrateStatusTone =
    | "online"
    | "offline"
    | "provisioning"
    | "suspended"
    | "muted"
    | "warning"
    | "running"
    | "stopped"
    | "pending";

type NormalizedTone = "running" | "stopped" | "pending" | "suspended" | "muted";

const toneClasses: Record<NormalizedTone, string> = {
    running: "bg-status-running-bg text-status-running border-current/15",
    stopped: "bg-status-stopped-bg text-status-stopped border-current/15",
    pending: "bg-status-pending-bg text-status-pending border-current/15",
    suspended: "bg-status-suspended-bg text-status-suspended border-current/15",
    muted: "bg-surface-sunken text-muted-foreground border-border",
};

const dotClasses: Record<NormalizedTone, string> = {
    running: "bg-status-running",
    stopped: "bg-status-stopped",
    pending: "bg-status-pending",
    suspended: "bg-status-suspended",
    muted: "bg-subtle-foreground",
};

export type BadgeVariant = "default" | "primary" | "running" | "stopped" | "pending" | "suspended";

const badgeVariantClasses: Record<BadgeVariant, string> = {
    default: "bg-surface-sunken text-muted-foreground border-border",
    primary: "bg-primary-soft text-primary border-primary/20",
    running: toneClasses.running,
    stopped: toneClasses.stopped,
    pending: toneClasses.pending,
    suspended: toneClasses.suspended,
};

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
    variant?: BadgeVariant;
}

export function Badge({
    variant = "default",
    className,
    children,
    ...props
}: BadgeProps) {
    return (
        <span
            className={cn(
                "inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-[11px] font-medium tracking-wide",
                badgeVariantClasses[variant],
                className,
            )}
            {...props}
        >
            {children}
        </span>
    );
}

function normalizeTone(tone: CrateStatusTone | "success" | "danger" | "info"): NormalizedTone {
    if (tone === "running" || tone === "online" || tone === "success") return "running";
    if (tone === "stopped" || tone === "offline" || tone === "danger") return "stopped";
    if (tone === "pending" || tone === "provisioning" || tone === "info" || tone === "warning") return "pending";
    if (tone === "suspended") return "suspended";
    return "muted";
}

/**
 * Standard StatusBadge for VirtFusion-style server & node states:
 * Running, Stopped, Pending/Provisioning, Suspended, plus muted fallback.
 */
export function StatusBadge({
    label,
    tone = "muted",
    pulse = false,
    className,
}: {
    label: string;
    tone?: CrateStatusTone | "success" | "danger" | "info";
    pulse?: boolean;
    className?: string;
}) {
    const normalizedTone = normalizeTone(tone);
    const shouldPulse = pulse && (normalizedTone === "running" || normalizedTone === "pending");

    return (
        <span
            className={cn(
                "inline-flex select-none items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium",
                toneClasses[normalizedTone],
                className,
            )}
        >
            <span className="relative inline-flex h-1.5 w-1.5 shrink-0 items-center justify-center" aria-hidden="true">
                {shouldPulse && (
                    <span
                        className={cn(
                            "absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 motion-reduce:hidden",
                            dotClasses[normalizedTone],
                        )}
                    />
                )}
                <span className={cn("relative inline-flex h-1.5 w-1.5 rounded-full", dotClasses[normalizedTone])} />
            </span>
            <span>{label}</span>
        </span>
    );
}

export default StatusBadge;
