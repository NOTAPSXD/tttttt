import Image from "next/image";
import { cn } from "@/app/components/ui/cn";
import type { OsIcon as OsIconName } from "@/lib/clientserver";

export type ExtendedOsIconName =
    | OsIconName
    | "almalinux"
    | "arch"
    | "alpine"
    | "linux";

/**
 * Brand assets live in `public/icons/os/` so they render crisply and keep
 * their authentic brand colors in both light and dark themes.
 */
const BRAND_ASSETS: Record<string, string> = {
    ubuntu: "/icons/os/ubuntu.svg",
    debian: "/icons/os/debian.svg",
    centos: "/icons/os/centos.svg",
    alma: "/icons/os/almalinux.svg",
    almalinux: "/icons/os/almalinux.svg",
    rocky: "/icons/os/rocky.svg",
    fedora: "/icons/os/fedora.svg",
    arch: "/icons/os/arch.svg",
    alpine: "/icons/os/alpine.svg",
    windows: "/icons/os/windows.svg",
};

function LinuxServerMark({ className }: { className?: string }) {
    return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
            <rect
                x="3"
                y="4"
                width="18"
                height="16"
                rx="3"
                stroke="currentColor"
                strokeWidth="1.6"
                className="text-muted-foreground"
            />
            <path
                d="m7.5 9.5 3 2.5-3 2.5"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="text-foreground"
            />
            <path
                d="M12.5 14.5h4"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                className="text-muted-foreground"
            />
        </svg>
    );
}

export function OsIcon({
    os = "generic",
    className,
    size = 24,
}: {
    os?: ExtendedOsIconName | (string & {});
    className?: string;
    size?: number;
}) {
    const normalized = String(os || "generic").toLowerCase();
    const asset = BRAND_ASSETS[normalized];

    return (
        <div
            className={cn("flex shrink-0 items-center justify-center", className)}
            style={{ width: size, height: size }}
        >
            {asset ? (
                <Image
                    src={asset}
                    alt=""
                    aria-hidden="true"
                    width={size}
                    height={size}
                    unoptimized
                    className="h-full w-full object-contain"
                />
            ) : (
                <LinuxServerMark className="h-full w-full" />
            )}
        </div>
    );
}

export default OsIcon;
