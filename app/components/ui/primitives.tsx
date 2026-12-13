/**
 * Shared UI primitives: StatusDot, EmptyState, Panel, InlineErrorPanel, LoadingState
 */
import React from "react";
import { AlertCircle, RefreshCw, Loader2 } from "lucide-react";
import { cn } from "@/app/components/ui/cn";
import type { ServerTone } from "@/lib/clientserver";

// ── StatusDot ────────────────────────────────────────────────────────────────
const dotColor: Record<string, string> = {
    success: "bg-status-running",
    online: "bg-status-running",
    running: "bg-status-running",
    danger: "bg-status-stopped",
    offline: "bg-status-stopped",
    stopped: "bg-status-stopped",
    warning: "bg-status-pending",
    info: "bg-status-pending",
    provisioning: "bg-status-pending",
    pending: "bg-status-pending",
    suspended: "bg-status-suspended",
    muted: "bg-subtle-foreground",
};

export interface StatusDotProps {
    tone: ServerTone | "online" | "offline" | "suspended" | "provisioning" | "running" | "stopped" | "pending";
    /** Whether to add a subtle pulse ring (only for live/transitioning states) */
    pulse?: boolean;
    className?: string;
    label?: string;
}

export function StatusDot({ tone, pulse = false, className, label }: StatusDotProps) {
    const isLive = pulse && (tone === "success" || tone === "online" || tone === "running" || tone === "pending");
    const color = dotColor[tone] || dotColor.muted;

    return (
        <span
            className={cn("relative inline-flex h-2 w-2 shrink-0 items-center justify-center", className)}
            aria-hidden={!label}
        >
            {label && <span className="sr-only">{label}</span>}
            {isLive && (
                <span
                    className={cn(
                        "absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 motion-reduce:hidden",
                        color,
                    )}
                    style={{ animationDuration: "2.5s" }}
                    aria-hidden="true"
                />
            )}
            <span
                className={cn("relative inline-flex h-1.5 w-1.5 rounded-full", color)}
                aria-hidden="true"
            />
        </span>
    );
}

// ── EmptyState ───────────────────────────────────────────────────────────────
export interface EmptyStateProps {
    icon: React.ReactNode;
    title: string;
    description?: string;
    action?: React.ReactNode;
    className?: string;
}

export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
    return (
        <div
            className={cn(
                "flex flex-col items-center justify-center gap-3 rounded-md border border-dashed border-border bg-surface p-8 text-center md:p-10",
                className,
            )}
        >
            <div
                className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface-sunken text-muted-foreground"
                aria-hidden="true"
            >
                {icon}
            </div>
            <div className="max-w-sm space-y-1">
                <h3 className="text-sm font-semibold tracking-tight text-foreground">
                    {title}
                </h3>
                {description && (
                    <p className="text-[13px] leading-relaxed text-muted-foreground">
                        {description}
                    </p>
                )}
            </div>
            {action && <div className="mt-1">{action}</div>}
        </div>
    );
}

// ── LoadingState ─────────────────────────────────────────────────────────────
export interface LoadingStateProps {
    message?: string;
    className?: string;
}

export function LoadingState({ message = "Loading data...", className }: LoadingStateProps) {
    return (
        <div
            className={cn(
                "flex flex-col items-center justify-center gap-3 rounded-md border border-border bg-surface p-10 text-center",
                className,
            )}
            role="status"
            aria-live="polite"
        >
            <Loader2 className="h-5 w-5 animate-spin text-primary" aria-hidden="true" />
            <p className="text-[13px] font-medium text-muted-foreground">{message}</p>
        </div>
    );
}

// ── Panel ────────────────────────────────────────────────────────────────────
export interface PanelProps extends React.HTMLAttributes<HTMLDivElement> {
    flush?: boolean;
}

export function Panel({ flush = false, className, children, ...props }: PanelProps) {
    return (
        <div
            className={cn(
                "rounded-md border border-border bg-surface",
                !flush && "p-5",
                className,
            )}
            {...props}
        >
            {children}
        </div>
    );
}

export function PanelHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
    return (
        <div
            className={cn("flex items-center justify-between gap-3 border-b border-border px-5 py-3.5", className)}
            {...props}
        />
    );
}

export function PanelTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
    return (
        <h3
            className={cn("text-sm font-semibold tracking-tight text-foreground", className)}
            {...props}
        />
    );
}

export function PanelBody({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
    return <div className={cn("p-5", className)} {...props} />;
}

// ── InlineErrorPanel ─────────────────────────────────────────────────────────
export interface InlineErrorPanelProps {
    message?: string;
    onRetry?: () => void;
    className?: string;
}

export function InlineErrorPanel({
    message = "Unable to load data at this time.",
    onRetry,
    className,
}: InlineErrorPanelProps) {
    return (
        <div
            className={cn(
                "flex items-center justify-between gap-3 rounded-md border border-status-stopped/25 bg-status-stopped-bg px-4 py-3 text-[13px]",
                className,
            )}
            role="alert"
        >
            <div className="flex min-w-0 items-center gap-2.5">
                <AlertCircle className="h-4 w-4 shrink-0 text-status-stopped" aria-hidden="true" />
                <span className="truncate text-foreground">{message}</span>
            </div>
            {onRetry && (
                <button
                    type="button"
                    onClick={onRetry}
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-sm border border-border-strong bg-surface px-2.5 text-xs font-medium text-foreground transition-colors duration-150 hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    Retry
                </button>
            )}
        </div>
    );
}
