import { StatCardSkeleton } from "@/app/components/client/StatCard";
import { ServerCardSkeleton } from "@/app/components/client/ServerCard";
import { Skeleton } from "@/app/components/ui/skeleton";

export default function ClientDashboardLoading() {
    return (
        <div className="space-y-6 pb-12" aria-busy="true" aria-label="Loading dashboard">
            {/* Header Skeleton */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div className="space-y-2">
                    <Skeleton className="h-3 w-36" />
                    <Skeleton className="h-8 w-64" />
                    <Skeleton className="h-3.5 w-48" />
                </div>
                <Skeleton className="h-9 w-32 rounded-sm" />
            </div>

            {/* 4 Stat Cards Skeleton */}
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <StatCardSkeleton />
                <StatCardSkeleton />
                <StatCardSkeleton />
                <StatCardSkeleton />
            </div>

            {/* Server List Skeleton */}
            <div className="space-y-3">
                <div className="flex items-center justify-between">
                    <Skeleton className="h-5 w-24" />
                    <Skeleton className="h-4 w-16" />
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <ServerCardSkeleton />
                    <ServerCardSkeleton />
                    <ServerCardSkeleton />
                </div>
            </div>

            {/* Traffic & Account Panel Skeleton */}
            <div className="grid grid-cols-1 gap-6 pt-2 lg:grid-cols-3">
                <div className="h-64 rounded-md border border-border bg-surface p-5 lg:col-span-2">
                    <Skeleton className="mb-6 h-4 w-32" />
                    <div className="mb-6 grid grid-cols-3 gap-3">
                        <Skeleton className="h-16 rounded-sm" />
                        <Skeleton className="h-16 rounded-sm" />
                        <Skeleton className="h-16 rounded-sm" />
                    </div>
                    <Skeleton className="h-24 rounded-sm" />
                </div>

                <div className="h-64 rounded-md border border-border bg-surface p-5">
                    <Skeleton className="mb-4 h-4 w-28" />
                    <div className="space-y-3">
                        <Skeleton className="h-7 rounded-sm" />
                        <Skeleton className="h-7 rounded-sm" />
                        <Skeleton className="h-7 rounded-sm" />
                        <Skeleton className="h-7 rounded-sm" />
                    </div>
                </div>
            </div>
        </div>
    );
}
