import * as React from "react";
import { cn } from "@/app/components/ui/cn";

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
    return (
        <div
            data-slot="card"
            className={cn(
                "rounded-xl border border-border bg-surface text-card-foreground transition-colors duration-150",
                className,
            )}
            {...props}
        />
    );
}

export function CardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
    return (
        <div
            data-slot="card-header"
            className={cn("flex flex-col gap-1 border-b border-border px-5 py-4", className)}
            {...props}
        />
    );
}

export function CardTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
    return (
        <h3
            data-slot="card-title"
            className={cn("text-sm font-semibold tracking-tight text-foreground", className)}
            {...props}
        />
    );
}

export function CardDescription({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
    return (
        <p
            data-slot="card-description"
            className={cn("text-[13px] leading-relaxed text-muted-foreground", className)}
            {...props}
        />
    );
}

export function CardAction({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
    return (
        <div
            data-slot="card-action"
            className={cn("ml-auto flex items-center gap-2", className)}
            {...props}
        />
    );
}

export function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
    return <div data-slot="card-content" className={cn("p-5", className)} {...props} />;
}

export function CardFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
    return (
        <div
            data-slot="card-footer"
            className={cn("border-t border-border bg-surface-sunken/50 px-5 py-3.5", className)}
            {...props}
        />
    );
}
