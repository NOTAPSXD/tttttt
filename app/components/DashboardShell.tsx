"use client";

import Sidebar from "@/app/components/Sidebar";
import NotificationCenter from "@/app/components/notifications/NotificationCenter";

export default function DashboardShell({
    user,
    children,
}: {
    user: any;
    children: React.ReactNode;
}) {
    return (
        <div className="flex h-screen min-h-dvh overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
            <Sidebar user={user} />

            <div className="relative flex flex-1 flex-col overflow-y-auto overflow-x-hidden">
                <header className="ch-navbar sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between border-b border-[var(--border-default)] px-4 sm:px-6 lg:px-8">
                    <div className="flex items-center gap-3">
                        <div className="w-11 md:hidden" aria-hidden="true" />
                        <div className="flex items-center gap-2">
                            <span className="ch-dot ch-dot-success" aria-hidden="true" />
                            <span className="hidden text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-secondary)] sm:inline-block">
                                CrateHost VPS Infrastructure
                            </span>
                        </div>
                    </div>

                    <div className="flex items-center gap-3">
                        <NotificationCenter />
                    </div>
                </header>

                <main className="w-full flex-1">
                    <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
                        {children}
                    </div>
                </main>
            </div>
        </div>
    );
}
