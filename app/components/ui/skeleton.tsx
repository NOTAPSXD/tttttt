import React from "react";
import { cn } from "@/app/components/ui/cn";

export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
    return (
        <div
            className={cn("animate-pulse rounded-sm bg-surface-sunken", className)}
            aria-hidden="true"
            {...props}
        />
    );
}

export function TextSkeleton({ className }: { className?: string }) {
    return <Skeleton className={cn("h-3.5 w-28", className)} />;
}

export function CardSkeleton({ className }: { className?: string }) {
    return (
        <div
            className={cn(
                "space-y-4 rounded-md border border-border bg-surface p-4",
                className,
            )}
            aria-hidden="true"
        >
            <div className="flex items-center justify-between">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-4 w-12 rounded-full" />
            </div>
            <div className="space-y-2">
                <Skeleton className="h-3 w-48" />
                <Skeleton className="h-3 w-24" />
            </div>
            <div className="flex items-center gap-2 pt-2">
                <Skeleton className="h-8 w-20 rounded-sm" />
                <Skeleton className="h-8 w-20 rounded-sm" />
            </div>
        </div>
    );
}

export function TableRowSkeleton({ cols = 4, className }: { cols?: number; className?: string }) {
    return (
        <div
            className={cn(
                "flex h-12 items-center justify-between gap-4 border-b border-border px-4",
                className,
            )}
            aria-hidden="true"
        >
            {Array.from({ length: cols }).map((_, i) => (
                <Skeleton
                    key={i}
                    className={cn(
                        "h-3.5",
                        i === 0 ? "w-36" : i === 1 ? "w-24" : "w-16",
                    )}
                />
            ))}
        </div>
    );
}

export default Skeleton;
