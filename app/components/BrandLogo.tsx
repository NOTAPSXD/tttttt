import { cn } from "@/app/components/ui/cn";

export function BrandMark({ className }: { className?: string }) {
    return (
        <svg
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className={cn("h-5 w-5 shrink-0 text-primary", className)}
        >
            <path
                d="M12 2.75L20 7.25V16.75L12 21.25L4 16.75V7.25L12 2.75Z"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinejoin="round"
            />
            <path
                d="M12 21.25V12M12 12L20 7.25M12 12L4 7.25"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinejoin="round"
            />
            <circle cx="12" cy="12" r="2" fill="currentColor" />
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
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary ring-1 ring-inset ring-primary/20">
                <BrandMark className={cn("h-4 w-4", markClassName)} />
            </span>
            {!collapsed && (
                <span className="text-[14px] font-semibold tracking-tight text-foreground">
                    CrateHost<span className="text-primary">.in</span>
                </span>
            )}
        </span>
    );
}

export default BrandWordmark;
