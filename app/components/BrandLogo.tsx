import Image from "next/image";
import { cn } from "@/app/components/ui/cn";

export function BrandMark({ className }: { className?: string }) {
    return (
        <Image src="/brand/cratehost-original.svg" width={38} height={38} alt="" unoptimized
            className={cn("size-9 shrink-0 transition-transform hover:-rotate-6", className)} />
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
        <span className={cn("inline-flex items-center gap-1.5", className)}>
            <BrandMark className={cn("size-9", markClassName)} />
            {!collapsed && (
                <span className="text-[17px] font-extrabold tracking-[-0.03em] text-foreground">
                    Crate<span className="text-orange-600 dark:text-orange-400">Host</span>
                </span>
            )}
        </span>
    );
}

export default BrandWordmark;
