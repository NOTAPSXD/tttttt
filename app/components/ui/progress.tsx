"use client";

import * as React from "react";
import { Progress as ProgressPrimitive } from "radix-ui";
import { cn } from "@/app/components/ui/cn";
import { clampPercent } from "@/lib/clientserver";

export type ProgressColor = "blue" | "green" | "red" | "amber" | "zinc" | "primary" | "running" | "stopped" | "pending" | "suspended";

const colorClasses: Record<ProgressColor, string> = {
    blue: "bg-primary",
    primary: "bg-primary",
    green: "bg-status-running",
    running: "bg-status-running",
    red: "bg-status-stopped",
    stopped: "bg-status-stopped",
    amber: "bg-status-pending",
    pending: "bg-status-pending",
    zinc: "bg-status-suspended",
    suspended: "bg-status-suspended",
};

export interface ResourceBarProps {
    value: number;
    max?: number;
    color?: ProgressColor;
    height?: "sm" | "md";
    className?: string;
}

export function ResourceBar({
    value,
    max = 100,
    color = "blue",
    height = "md",
    className,
}: ResourceBarProps) {
    const pct = max > 0 ? clampPercent((value / max) * 100) : 0;

    return (
        <div
            role="progressbar"
            aria-valuenow={Math.round(pct)}
            aria-valuemin={0}
            aria-valuemax={100}
            className={cn(
                "w-full overflow-hidden rounded-full bg-surface-sunken",
                height === "sm" ? "h-1.5" : "h-2",
                className,
            )}
        >
            <div
                className={cn("h-full rounded-full transition-[width] duration-300", colorClasses[color])}
                style={{ width: `${pct}%` }}
            />
        </div>
    );
}

export const Progress = React.forwardRef<
    React.ComponentRef<typeof ProgressPrimitive.Root>,
    React.ComponentPropsWithoutRef<typeof ProgressPrimitive.Root> & {
        indicatorClassName?: string;
    }
>(({ className, value, indicatorClassName, ...props }, ref) => (
    <ProgressPrimitive.Root
        ref={ref}
        data-slot="progress"
        className={cn(
            "relative h-2 w-full overflow-hidden rounded-full bg-surface-sunken",
            className,
        )}
        {...props}
    >
        <ProgressPrimitive.Indicator
            data-slot="progress-indicator"
            className={cn(
                "h-full w-full flex-1 bg-primary transition-all duration-300",
                indicatorClassName,
            )}
            style={{ transform: `translateX(-${100 - (value || 0)}%)` }}
        />
    </ProgressPrimitive.Root>
));
Progress.displayName = ProgressPrimitive.Root.displayName;

export default ResourceBar;
