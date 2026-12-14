import * as React from "react";
import { cn } from "@/app/components/ui/cn";

export const Input = React.forwardRef<
    HTMLInputElement,
    React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type, ...props }, ref) => (
    <input
        ref={ref}
        type={type}
        data-slot="input"
        className={cn(
            "flex h-9 w-full min-w-0 rounded-sm border border-border-strong bg-surface-sunken px-3 py-1 text-[13px] text-foreground shadow-xs transition-[color,box-shadow,border-color] outline-none",
            "placeholder:text-muted-foreground",
            "selection:bg-primary selection:text-primary-foreground",
            "file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-xs file:font-medium file:text-foreground",
            "focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20",
            "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
            className,
        )}
        {...props}
    />
));
Input.displayName = "Input";
