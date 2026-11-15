/**
 * Client Dashboard Loading State — Skeletons matching exact final layout.
 * Features a metallic silver glow and liquid shimmer for a high-end feel.
 */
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
                <Skeleton className="h-11 w-36 rounded-[8px]" />
            </div>

            {/* 4 Stat Cards Skeleton */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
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
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                    <ServerCardSkeleton />
                    <ServerCardSkeleton />
                    <ServerCardSkeleton />
                </div>
            </div>

            {/* Traffic & Account Panel Skeleton */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-2">
                <div className="lg:col-span-2 rounded-[8px] p-5 h-64 silver-glow-card">
                    <Skeleton className="h-4 w-32 mb-6" />
                    <div className="grid grid-cols-3 gap-3 mb-6">
                        <Skeleton className="h-16 rounded-[6px]" />
                        <Skeleton className="h-16 rounded-[6px]" />
                        <Skeleton className="h-16 rounded-[6px]" />
                    </div>
                    <Skeleton className="h-24 rounded-[6px]" />
                </div>

                <div className="rounded-[8px] p-5 h-64 silver-glow-card">
                    <Skeleton className="h-4 w-28 mb-4" />
                    <div className="space-y-3">
                        <Skeleton className="h-7 rounded-[6px]" />
                        <Skeleton className="h-7 rounded-[6px]" />
                        <Skeleton className="h-7 rounded-[6px]" />
                        <Skeleton className="h-7 rounded-[6px]" />
                    </div>
                </div>
            </div>
        </div>
    );
}
