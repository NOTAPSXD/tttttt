import { cn } from "@/app/components/ui/cn";

export function BrandMark({ className }: { className?: string }) {
    return (
        <svg
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className={cn("h-5 w-5 shrink-0 text-foreground", className)}
        >
            <path
                d="M12 2.5L20.25 7.25V16.75L12 21.5L3.75 16.75V7.25L12 2.5Z"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinejoin="round"
            />
            <path
                d="M12 12L20.25 7.25M12 12L3.75 7.25M12 12V21.5"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
            <path
                d="M12 6.75L16.5 9.35V14.65L12 17.25L7.5 14.65V9.35L12 6.75Z"
                fill="currentColor"
                fillOpacity="0.16"
            />
        </svg>
    );
}

export function BrandWordmark({
    className,
    markClassName,
    collapsed = false,
}: {
    className?: string;
    markClassName?: string;
    collapsed?: boolean;
}) {
    return (
        <span className={cn("inline-flex items-center gap-2.5", className)}>
            <BrandMark className={cn("h-5 w-5 text-foreground", markClassName)} />
            {!collapsed && (
                <span className="text-[14px] font-semibold tracking-tight text-foreground">
                    CrateHost
                </span>
            )}
        </span>
    );
}

export default BrandWordmark;
