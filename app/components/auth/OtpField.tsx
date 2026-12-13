/**
 * OtpField — single-line numeric code input (TOTP / recovery).
 *
 * Accessibility:
 *  - autocomplete="one-time-code"
 *  - inputMode="numeric" for numeric keyboard on mobile
 *  - pattern / maxLength constrain input on-device
 *  - Same label/error wiring as TextField
 */
"use client";

import { forwardRef, type InputHTMLAttributes } from "react";
import { cn } from "@/app/components/ui/cn";

export interface OtpFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
    label?: string;
    error?: string;
    id?: string;
}

export const OtpField = forwardRef<HTMLInputElement, OtpFieldProps>(
    function OtpField(
        {
            label = "Verification code",
            error,
            id,
            className,
            ...props
        },
        ref
    ) {
        const inputId = id ?? "field-otp";
        const errorId = `${inputId}-error`;

        return (
            <div className="flex flex-col gap-1.5">
                {label && (
                    <label
                        htmlFor={inputId}
                        className="text-xs font-medium text-muted-foreground"
                    >
                        {label}
                    </label>
                )}

                <input
                    ref={ref}
                    id={inputId}
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="\d*"
                    maxLength={16}
                    aria-invalid={error ? "true" : undefined}
                    aria-describedby={error ? errorId : undefined}
                    className={cn(
                        "h-11 w-full rounded-sm bg-surface-sunken border border-border px-3 text-center font-mono text-lg font-medium tracking-[0.35em] tabular-nums text-foreground placeholder:text-subtle-foreground/60 transition-colors duration-150 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-50",
                        error && "border-status-stopped focus:border-status-stopped focus:ring-status-stopped/20",
                        className,
                    )}
                    {...props}
                />

                {error && (
                    <p id={errorId} role="alert" className="text-xs text-status-stopped leading-snug">
                        {error}
                    </p>
                )}
            </div>
        );
    }
);

export default OtpField;
