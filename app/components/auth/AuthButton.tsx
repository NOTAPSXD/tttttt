/**
 * AuthButton — primary CTA button for auth forms.
 *
 * Matches VirtFusion full-width blue button with centered circular spinner
 * during loading state.
 */
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/app/components/ui/cn";

export interface AuthButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    loading?: boolean;
}

export function AuthButton({ loading, disabled, children, className, ...props }: AuthButtonProps) {
    return (
        <button
            type="submit"
            disabled={loading || disabled}
            aria-busy={loading}
            className={cn(
                "inline-flex h-11 w-full items-center justify-center gap-2 rounded-md bg-primary px-4 text-[15px] font-medium text-primary-foreground transition-colors duration-150 hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6] focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:cursor-not-allowed disabled:opacity-80",
                className,
            )}
            {...props}
        >
            {loading ? (
                <>
                    <span
                        className="h-5 w-5 animate-spin rounded-full border-2 border-white/25 border-t-white"
                        aria-hidden="true"
                    />
                    <span className="sr-only">Loading…</span>
                </>
            ) : (
                children
            )}
        </button>
    );
}

export default AuthButton;
