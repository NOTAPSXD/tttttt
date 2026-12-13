/**
 * TextField — labelled text / email / tel input for auth forms.
 *
 * Accessibility:
 *  - visible <label> associated via htmlFor/id
 *  - aria-describedby links error message
 *  - aria-invalid set on error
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
            <div className="flex flex-col gap-1.5">
                <label
                    htmlFor={inputId}
                    className="text-xs font-medium text-muted-foreground"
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
                            "h-9 w-full rounded-sm bg-surface-sunken border border-border px-3 text-sm text-foreground placeholder:text-subtle-foreground transition-colors duration-150 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-50",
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
