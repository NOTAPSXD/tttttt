import { Skeleton } from "@/app/components/ui/skeleton";

export default function VPSLoadingSkeleton() {
    return (
        <div className="min-h-screen bg-canvas font-sans text-foreground" aria-busy="true" aria-label="Loading server details">
            {/* Navbar */}
            <div className="sticky top-0 z-50 border-b border-border bg-surface/90 backdrop-blur-sm">
                <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between px-4 lg:px-6">
                    <div className="flex items-center gap-4">
                        <Skeleton className="h-10 w-10 rounded-sm" />
                        <div className="mx-2 hidden h-6 w-px bg-border md:block" />
                        <div>
                            <Skeleton className="mb-2 h-4 w-32" />
                            <Skeleton className="h-3 w-48" />
                        </div>
                    </div>
                    <Skeleton className="h-8 w-32 rounded-sm" />
                </div>

                {/* Navigation Tabs */}
                <div className="mx-auto flex max-w-[1600px] gap-6 overflow-x-auto border-t border-border px-4 lg:px-6">
                    {[1, 2, 3, 4].map(i => (
                        <div key={i} className="py-3">
                            <Skeleton className="h-5 w-20 rounded-sm" />
                        </div>
                    ))}
                </div>
            </div>

            {/* Main Content */}
            <div className="mx-auto max-w-[1600px] space-y-6 px-4 py-8 pb-20 lg:px-6">
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                    {/* LEFT: Controls & Info */}
                    <div className="space-y-6 lg:col-span-4">
                        <div className="overflow-hidden rounded-md border border-border bg-surface">
                            <div className="border-b border-border bg-surface-sunken p-4">
                                <Skeleton className="h-4 w-28" />
                            </div>
                            <div className="grid grid-cols-2 gap-3 p-4">
                                {[1, 2, 3, 4].map(i => (
                                    <Skeleton key={i} className="h-10 rounded-sm" />
                                ))}
                            </div>
                        </div>

                        <div className="overflow-hidden rounded-md border border-border bg-surface">
                            <div className="border-b border-border bg-surface-sunken p-4">
                                <Skeleton className="h-4 w-32" />
                            </div>
                            <div className="divide-y divide-border">
                                {[1, 2].map(i => (
                                    <div key={i} className="flex items-center gap-4 p-4">
                                        <Skeleton className="h-10 w-10 rounded-sm" />
                                        <div className="flex-1 space-y-2">
                                            <Skeleton className="h-4 w-32" />
                                            <Skeleton className="h-3 w-48" />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="rounded-md border border-border bg-surface p-5">
                            <div className="grid grid-cols-2 gap-x-4 gap-y-6">
                                {[1, 2, 3, 4].map(i => (
                                    <div key={i} className="flex items-start gap-3">
                                        <Skeleton className="mt-0.5 h-4 w-4 rounded-sm" />
                                        <div className="flex-1 space-y-2">
                                            <Skeleton className="h-3 w-16" />
                                            <Skeleton className="h-4 w-24" />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>

                    {/* RIGHT: Metrics */}
                    <div className="space-y-6 lg:col-span-8">
                        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                            {[1, 2, 3, 4].map(i => (
                                <div key={i} className="flex h-32 flex-col justify-between rounded-md border border-border bg-surface p-5">
                                    <div className="flex items-start justify-between">
                                        <div className="space-y-2">
                                            <Skeleton className="h-3 w-20" />
                                            <Skeleton className="h-6 w-16" />
                                        </div>
                                        <Skeleton className="h-5 w-5 rounded-sm" />
                                    </div>
                                    <Skeleton className="h-2 w-full rounded-full" />
                                </div>
                            ))}
                        </div>

                        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                            {[1, 2].map(i => (
                                <div key={i} className="rounded-md border border-border bg-surface p-5">
                                    <Skeleton className="mb-6 h-4 w-32" />
                                    <Skeleton className="h-[200px] w-full rounded-sm" />
                                </div>
                            ))}
                        </div>

                        <div className="rounded-md border border-border bg-surface p-5">
                            <div className="mb-4 flex items-end justify-between">
                                <div className="space-y-2">
                                    <Skeleton className="h-4 w-32" />
                                    <Skeleton className="h-3 w-24" />
                                </div>
                                <Skeleton className="h-5 w-40" />
                            </div>
                            <Skeleton className="h-2 w-full rounded-full" />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
