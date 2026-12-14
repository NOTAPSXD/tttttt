/**
 * OtpField — single-line numeric code input (TOTP / recovery).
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
            <div className="flex flex-col gap-2">
                {label && (
                    <label
                        htmlFor={inputId}
                        className="text-[14px] font-normal text-foreground/90"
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
                        "h-12 w-full rounded-md bg-[var(--auth-input-bg)] border border-[var(--auth-border)] px-3.5 text-center font-mono text-lg font-medium tracking-[0.35em] tabular-nums text-foreground placeholder:text-subtle-foreground/60 transition-colors duration-150 focus:outline-none focus:border-[#3b82f6] focus:ring-2 focus:ring-primary/25 disabled:cursor-not-allowed disabled:opacity-50",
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
