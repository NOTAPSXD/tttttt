"use client";

import { forwardRef, type ButtonHTMLAttributes } from "react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "outline" | "success";
type ButtonSize = "sm" | "md" | "lg" | "icon";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: ButtonVariant;
    size?: ButtonSize;
    loading?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
    primary:
        "bg-[var(--brand-primary)] text-[var(--brand-on-primary)] border border-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] hover:border-[var(--brand-primary-hover)] active:bg-[var(--brand-primary-press)]",
    secondary:
        "bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-strong)] hover:bg-[var(--bg-hover)]",
    outline:
        "bg-transparent text-[var(--text-primary)] border border-[var(--border-strong)] hover:bg-[var(--bg-hover)]",
    ghost:
        "bg-transparent text-[var(--text-secondary)] border border-transparent hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]",
    danger:
        "bg-[var(--danger-tint)] text-[var(--status-danger)] border border-[var(--status-danger)] hover:bg-[var(--status-danger)] hover:text-white",
    success:
        "bg-[var(--success-tint)] text-[var(--status-success)] border border-[var(--status-success)] hover:bg-[var(--status-success)] hover:text-white",
};

const sizeClasses: Record<ButtonSize, string> = {
    sm: "h-[30px] px-2.5 text-[12px] gap-1.5",
    md: "h-9 px-4 text-[13px] gap-2",
    lg: "h-[42px] px-5 text-[14px] gap-2",
    icon: "h-9 w-9",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
    ({ className, variant = "secondary", size = "md", loading, disabled, children, ...props }, ref) => {
        return (
            <button
                ref={ref}
                disabled={disabled || loading}
                className={cn(
                    "inline-flex select-none items-center justify-center rounded-[4px] font-medium leading-none transition-colors duration-150",
                    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)]",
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
