/**
 * ChassisAlert — compact inline status banner for the hardware console.
 *
 * Amber (`warn`) marks a degraded surface (upstream API down, missing
 * credentials, stale telemetry); red (`err`) marks a hard failure. The
 * banner is intentionally one line tall on desktop so it never pushes the
 * console readouts out of view, and wraps to two lines on a phone.
 */
import { ReactNode } from "react";
import { WarningIcon } from "@/app/components/icons/AdminIcons";
import { cn } from "@/app/components/ui/cn";

export type ChassisAlertTone = "warn" | "err";

export interface ChassisAlertProps {
    title: string;
    /** Detail line under the title — keep it short and factual. */
    detail?: ReactNode;
    tone?: ChassisAlertTone;
    className?: string;
}

export function ChassisAlert({
    title,
    detail,
    tone = "warn",
    className,
}: ChassisAlertProps) {
    return (
        <div
            role="alert"
            className={cn(
                "ch-alert",
                tone === "err" ? "ch-alert-err" : "ch-alert-warn",
                className,
            )}
        >
            <WarningIcon size={16} className="ch-alert-icon" aria-hidden="true" />
            <div className="ch-alert-body">
                <p className="ch-alert-title">{title}</p>
                {detail ? <p className="ch-alert-text mt-0.5 break-words">{detail}</p> : null}
            </div>
        </div>
    );
}

export default ChassisAlert;
