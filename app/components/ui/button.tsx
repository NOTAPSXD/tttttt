"use client";

import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/app/components/ui/cn";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "outline" | "success";
export type ButtonSize = "sm" | "md" | "lg" | "icon";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: ButtonVariant;
    size?: ButtonSize;
    loading?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
    primary:
        "bg-primary text-primary-foreground border border-primary hover:bg-primary-hover hover:border-primary-hover",
    secondary:
        "bg-surface text-foreground border border-border-strong hover:bg-surface-hover",
    outline:
        "bg-transparent text-foreground border border-border-strong hover:bg-surface-hover",
    ghost:
        "bg-transparent text-muted-foreground border border-transparent hover:bg-surface-hover hover:text-foreground",
    danger:
        "bg-status-stopped-bg text-status-stopped border border-status-stopped/30 hover:bg-status-stopped hover:text-white hover:border-status-stopped",
    success:
        "bg-status-running-bg text-status-running border border-status-running/30 hover:bg-status-running hover:text-white hover:border-status-running",
};

const sizeClasses: Record<ButtonSize, string> = {
    sm: "h-[30px] px-2.5 text-xs gap-1.5",
    md: "h-9 px-3.5 text-[13px] gap-2",
    lg: "h-10 px-5 text-sm gap-2",
    icon: "h-8 w-8",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
    ({ className, variant = "secondary", size = "md", loading, disabled, children, ...props }, ref) => {
        return (
            <button
                ref={ref}
                disabled={disabled || loading}
                className={cn(
                    "inline-flex select-none items-center justify-center rounded-sm font-medium leading-none transition-colors duration-150",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-canvas",
                    "disabled:pointer-events-none disabled:opacity-50",
                    variantClasses[variant],
                    sizeClasses[size],
                    className,
                )}
                {...props}
            >
                {children}
            </button>
        );
    },
);

Button.displayName = "Button";

export default Button;
