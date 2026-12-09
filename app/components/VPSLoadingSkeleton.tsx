import { Skeleton } from "@/app/components/ui/skeleton";

export default function VPSLoadingSkeleton() {
    return (
        <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] font-sans" aria-busy="true" aria-label="Loading server details">
            {/* Navbar */}
            <div className="border-b border-[var(--border-default)] bg-[var(--bg-canvas)]/80  sticky top-0 z-50">
                <div className="max-w-[1600px] mx-auto px-4 lg:px-6 h-16 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <Skeleton className="w-10 h-10 rounded-[4px]" />
                        <div className="h-6 w-px bg-white/[0.08] mx-2 hidden md:block" />
                        <div>
                            <Skeleton className="h-4 w-32 mb-2" />
                            <Skeleton className="h-3 w-48" />
                        </div>
                    </div>
                    <Skeleton className="h-8 w-32 rounded-[4px]" />
                </div>

                {/* Navigation Tabs */}
                <div className="max-w-[1600px] mx-auto px-4 lg:px-6 flex gap-6 overflow-x-auto border-t border-[var(--border-default)]/50">
                    {[1, 2, 3, 4].map(i => (
                        <div key={i} className="py-3">
                            <Skeleton className="h-8 w-24 rounded-[4px]" />
                        </div>
                    ))}
                </div>
            </div>

            {/* Main Content */}
            <div className="max-w-[1600px] mx-auto px-4 lg:px-6 py-8 pb-20 space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* LEFT: Controls & Info */}
                    <div className="lg:col-span-4 space-y-6">
                        {/* Power Controls */}
                        <div className="silver-glow-card rounded-[6px] overflow-hidden">
                            <div className="p-4 border-b border-[var(--border-default)] bg-white/[0.02]">
                                <Skeleton className="h-4 w-28" />
                            </div>
                            <div className="p-4 grid grid-cols-2 gap-3">
                                {[1, 2, 3, 4].map(i => (
                                    <Skeleton key={i} className="h-12 rounded-[4px]" />
                                ))}
                            </div>
                        </div>

                        {/* Quick Actions */}
                        <div className="silver-glow-card rounded-[6px] overflow-hidden">
                            <div className="p-4 border-b border-[var(--border-default)] bg-white/[0.02]">
                                <Skeleton className="h-4 w-32" />
                            </div>
                            <div className="divide-y divide-[var(--border-default)]">
                                {[1, 2].map(i => (
                                    <div key={i} className="p-4 flex items-center gap-4">
                                        <Skeleton className="w-10 h-10 rounded-[4px]" />
                                        <div className="flex-1 space-y-2">
                                            <Skeleton className="h-4 w-32" />
                                            <Skeleton className="h-3 w-48" />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Specs */}
                        <div className="silver-glow-card rounded-[6px] p-5">
                            <div className="grid grid-cols-2 gap-y-6 gap-x-4">
                                {[1, 2, 3, 4].map(i => (
                                    <div key={i} className="flex items-start gap-3">
                                        <Skeleton className="w-4 h-4 rounded mt-0.5" />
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
                    <div className="lg:col-span-8 space-y-6">
                        {/* Live Metrics Grid */}
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                            {[1, 2, 3, 4].map(i => (
                                <div key={i} className="silver-glow-card rounded-[6px] p-5 h-32 flex flex-col justify-between">
                                    <div className="flex justify-between items-start">
                                        <div className="space-y-2">
                                            <Skeleton className="h-3 w-20" />
                                            <Skeleton className="h-6 w-16" />
                                        </div>
                                        <Skeleton className="w-5 h-5 rounded" />
                                    </div>
                                    <Skeleton className="h-2 w-full rounded-full" />
                                </div>
                            ))}
                        </div>

                        {/* Charts */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {[1, 2].map(i => (
                                <div key={i} className="silver-glow-card rounded-[6px] p-5">
                                    <Skeleton className="h-4 w-32 mb-6" />
                                    <Skeleton className="h-[200px] w-full rounded-[4px]" />
                                </div>
                            ))}
                        </div>

                        {/* Network Usage Bar */}
                        <div className="silver-glow-card rounded-[6px] p-5">
                            <div className="flex justify-between items-end mb-4">
                                <div className="space-y-2">
                                    <Skeleton className="h-4 w-32" />
                                    <Skeleton className="h-3 w-24" />
                                </div>
                                <Skeleton className="h-5 w-40" />
                            </div>
                            <Skeleton className="w-full h-2 rounded-full" />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
