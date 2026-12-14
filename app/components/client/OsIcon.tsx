import { Terminal } from "lucide-react";
import { cn } from "@/app/components/ui/cn";
import type { OsIcon as OsIconName } from "@/lib/clientserver";

const brandTiles: Record<string, { bg: string; label: string }> = {
    alma: { bg: "bg-status-stopped-bg text-status-stopped", label: "Al" },
    centos: { bg: "bg-primary-soft text-primary", label: "Ce" },
    rocky: { bg: "bg-status-running-bg text-status-running", label: "Ro" },
    fedora: { bg: "bg-primary-soft text-primary", label: "Fe" },
};

function UbuntuMark({ className }: { className?: string }) {
    return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="9.5" fill="#E95420" />
            <circle cx="12" cy="12" r="4.2" stroke="#FFFFFF" strokeWidth="1.9" />
            <circle cx="12" cy="5.6" r="1.2" fill="#FFFFFF" />
            <circle cx="17.5" cy="15.2" r="1.2" fill="#FFFFFF" />
            <circle cx="6.5" cy="15.2" r="1.2" fill="#FFFFFF" />
        </svg>
    );
}

function DebianMark({ className }: { className?: string }) {
    return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
            <path
                d="M12 2.2c-5.4 0-9.8 4.4-9.8 9.8a8.4 8.4 0 0 0 4.2 7.3l1-2.2a6.2 6.2 0 0 1-3-5.3c0-2 1-4.4 3.3-6.2l.9 2.4c-.9.8-1.4 1.8-1.3 2.8.2 3.6 3.3 5.6 6.1 5.1v-2.6c1.6.4 3 .8 4 1.9 1.1 1.2 1 2.8.6 4.1-.8 2.2-2.5 3.7-2.5 3.7l-1.3-1.9c.9-.6 1.8-1.6 2.3-3 .5-1.4.4-2.8-.3-4-1-1.3-2.6-1.8-4.6-2.2-.3-.1-.5-.3-.6-.6l.4-2c.5 0 1 .1 1.6 0 .7-.2 1.4-.9 1.2-2.7C14.2 3.9 13.1 2.2 12 2.2Z"
                fill="#A80030"
            />
        </svg>
    );
}

function WindowsMark({ className }: { className?: string }) {
    return (
        <svg viewBox="0 0 24 24" className={className} fill="#4C9BDF" aria-hidden="true">
            <path d="M3 4.5 11 3.6v7.7H3V4.5ZM12 3.4l9-1v8.9h-9V3.4ZM3 12.7h8v7.7l-8-.9v-6.8ZM12 12.7h9v8l-9-1v-7Z" />
        </svg>
    );
}

export function OsIcon({ os = "generic", className, size = 24 }: { os?: OsIconName; className?: string; size?: number }) {
    const name: OsIconName = os;

    const inner = () => {
        if (name === "ubuntu") return <UbuntuMark className="h-full w-full" />;
        if (name === "debian") return <DebianMark className="h-full w-full" />;
        if (name === "windows") return <WindowsMark className="h-full w-full" />;
        const tile = brandTiles[name] || null;
        if (tile) {
            return (
                <div
                    className={cn(
                        "flex h-full w-full items-center justify-center rounded-full text-[10px] font-semibold tracking-tight",
                        tile.bg,
                    )}
                >
                    {tile.label}
                </div>
            );
        }
        return <Terminal className="h-4/5 w-4/5 text-muted-foreground" />;
    };

    return (
        <div
            className={cn(
                "flex shrink-0 items-center justify-center",
                className,
            )}
            style={{ width: size, height: size }}
        >
            {inner()}
        </div>
    );
}

export default OsIcon;
