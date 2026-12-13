/**
 * AuthButton — primary CTA button for auth forms.
 *
 * - Prevents double-submit via `disabled` when loading
 * - Shows spinner inline; replaces label text to avoid layout shift
 */
import { Loader2 } from "lucide-react";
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
                "inline-flex h-9 w-full items-center justify-center gap-2 rounded-sm bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors duration-150 hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-50",
                className,
            )}
            {...props}
        >
            {loading ? (
                <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span className="sr-only">Loading…</span>
                </>
            ) : (
                children
            )}
        </button>
    );
}

export default AuthButton;
