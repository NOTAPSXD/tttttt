/**
 * StatCard — compact VirtFusion-style metric card for dashboard & fleet stats.
 * Rendered as a machined chassis tile (`.ch-kpi`) so client and admin
 * readouts share the same hardware-console language.
 */
import React from "react";
import { StatusDot } from "@/app/components/ui/primitives";
import { ResourceBar, type ProgressColor } from "@/app/components/ui/progress";
import { Skeleton } from "@/app/components/ui/skeleton";
import { cn } from "@/app/components/ui/cn";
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
    /** Optional compact progress bar rendered below the value. */
    progress?: {
        value: number;
        max?: number;
        color?: ProgressColor;
    };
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
    progress,
    className,
}: StatCardProps) {
    const displayValue = value && value.trim().length > 0 ? value : "-";

    return (
        <div className={cn("ch-kpi rounded-xl p-4", className)}>
            {/* Header row: label + status dot / muted icon */}
            <div className="flex items-start justify-between gap-2">
                <span className="ch-eyebrow truncate">{label}</span>
                <div className="flex shrink-0 items-center gap-2">
                    {showDot && (
                        <StatusDot
                            tone={tone}
                            pulse={tone === "success"}
                        />
                    )}
                    {icon && (
                        <span className="text-[color:var(--ch-accent)]" aria-hidden="true">
                            {icon}
                        </span>
                    )}
                </div>
            </div>

            {/* Value row */}
            <div className="mt-2.5 flex items-baseline gap-1.5">
                <span className="ch-readout truncate text-2xl font-semibold leading-tight text-foreground">
                    {displayValue}
                </span>
                {unit && displayValue !== "-" && (
                    <span className="text-xs font-medium text-muted-foreground">
                        {unit}
                    </span>
                )}
            </div>

            {/* Optional ResourceBar */}
            {progress && (
                <div className="mt-2.5">
                    <ResourceBar
                        value={progress.value}
                        max={progress.max}
                        color={progress.color}
                        height="sm"
                    />
                </div>
            )}

            {/* Context row */}
            {sub && (
                <p className="mt-1.5 truncate text-xs leading-normal text-muted-foreground">
                    {sub}
                </p>
            )}
        </div>
    );
}

export function StatCardSkeleton() {
    return (
        <div className="ch-kpi rounded-xl p-4" aria-hidden="true">
            <div className="mb-3 flex items-center justify-between">
                <Skeleton className="h-3.5 w-20" />
                <Skeleton className="h-4 w-4 rounded-sm" />
            </div>
            <Skeleton className="mb-2 h-7 w-16" />
            <Skeleton className="h-3 w-28" />
        </div>
    );
}

export default StatCard;
