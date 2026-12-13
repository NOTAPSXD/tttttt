/**
 * PasswordField — password input with accessible show/hide toggle.
 *
 * Accessibility:
 *  - Toggle button has aria-label and aria-pressed
 *  - Type switches between "password" and "text"
 *  - Same label/error wiring as TextField
 */
"use client";

import { forwardRef, useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/app/components/ui/cn";

export interface PasswordFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
    label: string;
    error?: string;
    /** Slot rendered after the label on the same row (e.g. "Forgot password?" link) */
    labelSuffix?: React.ReactNode;
}

export const PasswordField = forwardRef<HTMLInputElement, PasswordFieldProps>(
    function PasswordField({ label, error, labelSuffix, id, className, ...props }, ref) {
        const [visible, setVisible] = useState(false);
        const inputId = id ?? `field-${label.toLowerCase().replace(/\s+/g, "-")}`;
        const errorId = `${inputId}-error`;

        return (
            <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                    <label
                        htmlFor={inputId}
                        className="text-xs font-medium text-muted-foreground"
                    >
                        {label}
                    </label>
                    {labelSuffix}
                </div>

                <div className="relative">
                    <input
                        ref={ref}
                        id={inputId}
                        type={visible ? "text" : "password"}
                        aria-invalid={error ? "true" : undefined}
                        aria-describedby={error ? errorId : undefined}
                        className={cn(
                            "h-9 w-full rounded-sm bg-surface-sunken border border-border px-3 pr-10 text-sm text-foreground placeholder:text-subtle-foreground transition-colors duration-150 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-50",
                            error && "border-status-stopped focus:border-status-stopped focus:ring-status-stopped/20",
                            className,
                        )}
                        {...props}
                    />
                    <button
                        type="button"
                        aria-label={visible ? "Hide password" : "Show password"}
                        aria-pressed={visible}
                        onClick={() => setVisible((v) => !v)}
                        tabIndex={0}
                        className="absolute right-0 top-0 flex h-full w-9 items-center justify-center rounded-r-sm text-subtle-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                        {visible ? (
                            <EyeOff className="h-4 w-4" strokeWidth={1.75} />
                        ) : (
                            <Eye className="h-4 w-4" strokeWidth={1.75} />
                        )}
                    </button>
                </div>

                {error && (
                    <p id={errorId} role="alert" className="text-xs text-status-stopped leading-snug">
                        {error}
                    </p>
                )}
            </div>
        );
    }
);

export default PasswordField;
