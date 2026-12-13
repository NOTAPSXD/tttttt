import { Skeleton } from "@/app/components/ui/skeleton";

export default function ServersLoading() {
    return (
        <div className="space-y-6 pb-24 md:pb-8" aria-busy="true" aria-label="Loading servers">
            <div className="flex items-end justify-between">
                <div>
                    <Skeleton className="h-7 w-36" />
                    <Skeleton className="mt-2 h-4 w-64" />
                </div>
                <Skeleton className="h-7 w-32 rounded-full" />
            </div>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
                {Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="rounded-md border border-border bg-surface p-4">
                        <Skeleton className="h-3.5 w-24" />
                        <Skeleton className="mt-3 h-7 w-16" />
                        <Skeleton className="mt-2 h-3 w-28" />
                    </div>
                ))}
            </div>

            <div className="overflow-hidden rounded-md border border-border bg-surface">
                <div className="border-b border-border bg-surface-sunken px-4 py-3">
                    <Skeleton className="h-3.5 w-48" />
                </div>
                {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="flex h-12 items-center justify-between gap-4 border-b border-border px-4 last:border-b-0">
                        <Skeleton className="h-4 w-40" />
                        <Skeleton className="h-5 w-16 rounded-full" />
                        <Skeleton className="h-5 w-28 rounded-sm" />
                        <Skeleton className="h-4 w-24" />
                        <Skeleton className="h-7 w-16 rounded-sm" />
                    </div>
                ))}
            </div>
        </div>
    );
}
