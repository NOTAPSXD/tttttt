"use client";

import * as React from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/app/components/ui/cn";

export const buttonVariants = cva(
    [
        "inline-flex select-none items-center justify-center rounded-sm font-medium leading-none",
        "transition-colors duration-150",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-canvas",
        "disabled:pointer-events-none disabled:opacity-50",
        "[&_svg]:pointer-events-none [&_svg]:shrink-0",
    ],
    {
        variants: {
            variant: {
                default:
                    "bg-primary text-primary-foreground border border-primary hover:bg-primary-hover hover:border-primary-hover",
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
                destructive:
                    "bg-status-stopped text-white border border-status-stopped hover:bg-status-stopped/90",
                success:
                    "bg-status-running-bg text-status-running border border-status-running/30 hover:bg-status-running hover:text-white hover:border-status-running",
            },
            size: {
                default: "h-9 px-3.5 text-[13px] gap-2",
                xs: "h-7 px-2 text-xs gap-1",
                sm: "h-[30px] px-2.5 text-xs gap-1.5",
                md: "h-9 px-3.5 text-[13px] gap-2",
                lg: "h-10 px-5 text-sm gap-2",
                icon: "h-8 w-8",
                "icon-sm": "h-7 w-7",
            },
        },
        defaultVariants: {
            variant: "secondary",
            size: "md",
        },
    },
);

export type ButtonVariant = NonNullable<VariantProps<typeof buttonVariants>["variant"]>;
export type ButtonSize = NonNullable<VariantProps<typeof buttonVariants>["size"]>;

export interface ButtonProps
    extends React.ButtonHTMLAttributes<HTMLButtonElement>,
        VariantProps<typeof buttonVariants> {
    asChild?: boolean;
    loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
    ({ className, variant = "secondary", size = "md", asChild = false, loading, disabled, children, ...props }, ref) => {
        const Comp = asChild ? Slot.Root : "button";
        return (
            <Comp
                ref={ref}
                disabled={disabled || loading}
                className={cn(buttonVariants({ variant, size }), className)}
                {...props}
            >
                {loading && !asChild && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                {children}
            </Comp>
        );
    },
);

Button.displayName = "Button";

export default Button;
