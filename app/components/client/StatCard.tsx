/**
 * StatCard — neutral information-dense card for dashboard metrics.
 *
 * Rules:
 * - Identical visual weight and styling for all cards (neutral surface var(--bg-surface), border var(--border-default), radius 8px).
 * - Status communicated ONLY by a small StatusDot, never by card border or card color.
 * - Values semibold, not heavy-black.
 * - "-" shown when value is unknown or absent (never fake "0%" or metrics for missing data).
 * - 150ms transitions.
 */
import React from "react";
import { StatusDot } from "@/app/components/ui/primitives";
import { Skeleton } from "@/app/components/ui/skeleton";
import type { ServerTone } from "@/lib/clientserver";

export interface StatCardProps {
    label: string;
    /** The main numeric or string value. Pass "-" when data is unavailable. */
    value: string;
    unit?: string;
    /** One-line context shown below the value */
    sub?: string;
    icon?: React.ReactNode;
    /** Controls the StatusDot color only. Does NOT change card background or border. */
    tone?: ServerTone;
    /** Whether to show the status dot. */
    showDot?: boolean;
    className?: string;
}

export function StatCard({
    label,
    value,
    unit,
    sub,
    icon,
    tone = "muted",
    showDot = false,
    className,
}: StatCardProps) {
    const displayValue = value && value.trim().length > 0 ? value : "-";

    return (
        <div
            className={`relative rounded-[8px] bg-[var(--bg-surface)] p-4.5 transition-colors duration-150 hover:border-[var(--border-strong)] ${className || ""}`}
            style={{
                border: "1px solid var(--border-default)",
            }}
        >
            {/* Header row: label + icon / status dot */}
            <div className="flex items-center justify-between gap-2 mb-2.5">
                <span
                    className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]"
                >
                    {label}
                </span>
                <div className="flex items-center gap-2">
                    {showDot && (
                        <StatusDot
                            tone={tone}
                            pulse={tone === "success"}
                        />
                    )}
                    {icon && (
                        <span className="text-[var(--text-secondary)]" aria-hidden="true">
                            {icon}
                        </span>
                    )}
                </div>
            </div>

            {/* Value row */}
            <div className="flex items-baseline gap-1.5">
                <span className="text-[22px] font-semibold leading-tight tracking-tight text-[var(--text-primary)]">
                    {displayValue}
                </span>
                {unit && displayValue !== "-" && (
                    <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                        {unit}
                    </span>
                )}
            </div>

            {/* Context row */}
            {sub && (
                <p className="mt-1.5 text-[12px] leading-normal text-[var(--text-secondary)] truncate">
                    {sub}
                </p>
            )}
        </div>
    );
}

export function StatCardSkeleton() {
    return (
        <div className="rounded-[8px] p-4.5 silver-glow-card">
            <div className="flex items-center justify-between mb-3">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-3.5 w-3.5 rounded-full" />
            </div>
            <Skeleton className="h-6 w-16 mb-2" />
            <Skeleton className="h-3 w-28" />
        </div>
    );
}

export default StatCard;
