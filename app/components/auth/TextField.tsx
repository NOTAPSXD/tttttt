/**
 * TextField — labelled text / email / tel input for auth forms.
 */
import { forwardRef, type InputHTMLAttributes } from "react";
import { cn } from "@/app/components/ui/cn";

export interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
    /** Visible label text */
    label: string;
    /** Optional helper / error message shown below the input */
    error?: string;
    /** Trailing content rendered inside the input on the right (e.g. icon button) */
    suffix?: React.ReactNode;
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(
    function TextField({ label, error, suffix, id, className, ...props }, ref) {
        const inputId = id ?? `field-${label.toLowerCase().replace(/\s+/g, "-")}`;
        const errorId = `${inputId}-error`;

        return (
            <div className="flex flex-col gap-2">
                <label
                    htmlFor={inputId}
                    className="text-[14px] font-normal text-foreground/90"
                >
                    {label}
                </label>

                <div className="relative">
                    <input
                        ref={ref}
                        id={inputId}
                        aria-invalid={error ? "true" : undefined}
                        aria-describedby={error ? errorId : undefined}
                        className={cn(
                            "h-11 w-full rounded-md bg-[var(--auth-input-bg)] border border-[var(--auth-border)] px-3.5 text-[15px] text-foreground placeholder:text-subtle-foreground transition-colors duration-150 focus:outline-none focus:border-[#3b82f6] focus:ring-2 focus:ring-primary/25 disabled:cursor-not-allowed disabled:opacity-50",
                            error && "border-status-stopped focus:border-status-stopped focus:ring-status-stopped/20",
                            suffix && "pr-10",
                            className,
                        )}
                        {...props}
                    />
                    {suffix && (
                        <div className="absolute right-0 top-0 flex h-full items-center pr-3">
                            {suffix}
                        </div>
                    )}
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

export default TextField;
