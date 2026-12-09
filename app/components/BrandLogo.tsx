import { cn } from "@/app/components/ui/cn";

/**
 * CrateHost brand mark — three cube bars with an orange accent cap.
 * Uses currentColor for the bars so it works on light and dark surfaces.
 */
export function BrandMark({ className }: { className?: string }) {
    return (
        <svg
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className={cn("h-5 w-5", className)}
        >
            <rect x="2" y="8" width="5.5" height="14" rx="1" fill="currentColor" />
            <rect x="9.25" y="4" width="5.5" height="18" rx="1" fill="currentColor" />
            <rect x="16.5" y="10" width="5.5" height="12" rx="1" fill="currentColor" />
            <rect x="9.25" y="4" width="5.5" height="3.5" rx="1" fill="var(--brand-primary)" />
        </svg>
    );
}

export function BrandWordmark({
    className,
    markClassName,
}: {
    className?: string;
    markClassName?: string;
}) {
    return (
        <span className={cn("inline-flex items-center gap-2", className)}>
            <BrandMark className={markClassName} />
            <span className="text-[13px] font-semibold tracking-[0.08em] text-[var(--text-primary)]">
                CRATEHOST<span className="text-[var(--brand-primary)]">.in</span>
            </span>
        </span>
    );
}

export default BrandWordmark;
