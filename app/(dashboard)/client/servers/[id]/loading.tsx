import { Skeleton } from "@/app/components/ui/skeleton";

export default function ServerDetailLoading() {
    return (
        <div className="space-y-5 pb-24 md:pb-8" aria-busy="true" aria-label="Loading server details">
            {/* Header Card Skeleton */}
            <div className="rounded-md border border-border bg-surface p-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex items-center gap-3.5">
                        <Skeleton className="h-11 w-11 rounded-sm" />
                        <div className="space-y-2">
                            <div className="flex items-center gap-2">
                                <Skeleton className="h-6 w-44" />
                                <Skeleton className="h-5 w-16 rounded-full" />
                            </div>
                            <Skeleton className="h-4 w-56" />
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {[1, 2, 3, 4, 5].map((i) => (
                            <Skeleton key={i} className="h-8 w-20 rounded-sm" />
                        ))}
                    </div>
                </div>
            </div>

            {/* Tabs Skeleton */}
            <div className="flex gap-6 border-b border-border pb-2.5">
                {Array.from({ length: 7 }).map((_, i) => (
                    <Skeleton key={i} className="h-4 w-16" />
                ))}
            </div>

            {/* Split Grid Skeleton */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                <div className="space-y-5 lg:col-span-2">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        {[1, 2, 3].map((i) => (
                            <div key={i} className="rounded-md border border-border bg-surface p-4">
                                <Skeleton className="h-3.5 w-20" />
                                <Skeleton className="mt-3 h-1.5 w-full rounded-full" />
                                <Skeleton className="mt-2 h-3 w-24" />
                            </div>
                        ))}
                    </div>
                    <Skeleton className="h-48 w-full rounded-md" />
                    <Skeleton className="h-48 w-full rounded-md" />
                </div>
                <div className="rounded-md border border-border bg-surface p-5 lg:col-span-1">
                    <Skeleton className="mb-4 h-4 w-36" />
                    <div className="space-y-2.5 rounded-sm border border-border bg-surface-sunken p-3.5">
                        {Array.from({ length: 8 }).map((_, i) => (
                            <div key={i} className="flex justify-between">
                                <Skeleton className="h-3 w-16" />
                                <Skeleton className="h-3 w-24" />
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}
