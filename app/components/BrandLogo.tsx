import { cn } from "@/app/components/ui/cn";

export function BrandMark({ className }: { className?: string }) {
    return (
        <img
            src="/brand/logo-mark.svg"
            alt=""
            aria-hidden="true"
            className={cn("h-5 w-5 shrink-0", className)}
            draggable={false}
        />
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
        <span className={cn("inline-flex items-center gap-2.5", className)}>
            <BrandMark className={markClassName} />
            <span className="text-[13px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                CrateHost<span className="text-[var(--brand-primary)]">.in</span>
            </span>
        </span>
    );
}

export default BrandWordmark;
