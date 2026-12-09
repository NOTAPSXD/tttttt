import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { clampPercent } from "@/lib/clientserver";

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

type ProgressColor = "blue" | "green" | "red" | "amber" | "zinc";

const colorClasses: Record<ProgressColor, string> = {
    blue: "bg-[var(--brand-primary)]",
    green: "bg-[var(--status-success)]",
    red: "bg-[var(--status-danger)]",
    amber: "bg-[var(--status-warning)]",
    zinc: "bg-[var(--text-muted)]",
};

const trackClasses: Record<ProgressColor, string> = {
    blue: "bg-[var(--bg-elevated)]",
    green: "bg-[var(--bg-elevated)]",
    red: "bg-[var(--bg-elevated)]",
    amber: "bg-[var(--bg-elevated)]",
    zinc: "bg-[var(--bg-elevated)]",
};

interface ResourceBarProps {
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
                "w-full overflow-hidden rounded-[2px]",
                trackClasses[color],
                height === "sm" ? "h-1.5" : "h-[6px]",
                className,
            )}
        >
            <div
                className={cn("h-full rounded-[2px] transition-[width] duration-300", colorClasses[color])}
                style={{ width: `${pct}%` }}
            />
        </div>
    );
}

export default ResourceBar;
