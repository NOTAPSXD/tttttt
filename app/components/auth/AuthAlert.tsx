/**
 * AuthAlert — inline status banner for auth forms.
 *
 * Accessibility:
 *  - role="alert" so screen readers announce it immediately on mount
 *  - variant="error" uses semantic stopped/danger tokens; variant="success" uses running/success tokens
 */
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { cn } from "@/app/components/ui/cn";

export interface AuthAlertProps {
    variant: "error" | "success";
    message: string;
}

export function AuthAlert({ variant, message }: AuthAlertProps) {
    const isError = variant === "error";

    return (
        <div
            role="alert"
            aria-live="assertive"
            className={cn(
                "flex items-start gap-2.5 rounded-sm border px-3.5 py-2.5 text-[13px] leading-snug",
                isError
                    ? "border-status-stopped/25 bg-status-stopped-bg text-status-stopped"
                    : "border-status-running/25 bg-status-running-bg text-status-running",
            )}
        >
            {isError ? (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span className="font-medium">{message}</span>
        </div>
    );
}

export default AuthAlert;
