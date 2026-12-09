"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";
import {
    LayoutDashboard, FileText, Settings, LogOut,
    Menu, X, Mail, BarChart3, Users,
    ArrowLeftRight, Server, Terminal, Cloud
} from "lucide-react";
import { signOut } from "next-auth/react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { BrandWordmark } from "@/app/components/BrandLogo";

function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

const clientRoutes = [
    { name: "Dashboard", icon: LayoutDashboard, href: "/client" },
    { name: "Servers",   icon: Server,          href: "/client/servers" },
    { name: "Settings",  icon: Settings,        href: "/client/settings" },
];

const adminRoutes = [
    { name: "Overview",        icon: LayoutDashboard, href: "/admin" },
    { name: "VM1 (Aspire)",    icon: Server,          href: "/admin/vm1" },
    { name: "VM2 (VisiHost)",  icon: Cloud,           href: "/admin/vm2" },
    { name: "Analytics",       icon: BarChart3,       href: "/admin/analytics" },
    { name: "Users",           icon: Users,           href: "/admin/users" },
    { name: "Send Mail",       icon: Mail,            href: "/admin/mail/send" },
    { name: "Mail Logs",       icon: FileText,        href: "/admin/mail/logs" },
    { name: "Console",         icon: Terminal,        href: "/admin/console" },
];

export default function Sidebar({ user }: { user: any }) {
    const pathname    = usePathname();
    const isAdmin     = user?.role === "ADMIN" || user?.role === "SUPER_ADMIN";
    const isAdminPath = pathname.startsWith("/admin");
    const ctx         = isAdminPath ? "ADMIN" : "CLIENT";
    const [open, setOpen] = useState(false);
    const routes      = ctx === "ADMIN" ? adminRoutes : clientRoutes;

    useEffect(() => {
        setOpen(false);
    }, [pathname]);

    useEffect(() => {
        if (!open) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") setOpen(false);
        };
        document.addEventListener("keydown", handleKeyDown);
        return () => document.removeEventListener("keydown", handleKeyDown);
    }, [open]);

    useEffect(() => {
        document.body.style.overflow = open ? "hidden" : "";
        return () => {
            document.body.style.overflow = "";
        };
    }, [open]);

    const SidebarContent = ({ isMobile }: { isMobile?: boolean }) => (
        <div
            className={cn(
                "flex h-full flex-col bg-[var(--bg-surface)] text-[var(--text-primary)]",
                isMobile ? "w-full" : "w-[240px]"
            )}
        >
            {/* Brand */}
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--border-default)] px-4">
                <Link
                    href={ctx === "ADMIN" ? "/admin" : "/client"}
                    className="flex min-w-0 items-center gap-2.5"
                    aria-label="CrateHost home"
                >
                    <BrandWordmark markClassName="h-[18px] w-[18px] text-[var(--text-primary)]" />
                    <span className="sr-only">
                        {ctx === "ADMIN" ? "Admin Panel" : "Client Portal"}
                    </span>
                </Link>
                <span className="hidden text-[10px] font-medium uppercase tracking-[0.05em] text-[var(--text-muted)] sm:inline">
                    {ctx === "ADMIN" ? "Admin" : "Client"}
                </span>

                {isMobile && (
                    <button
                        onClick={() => setOpen(false)}
                        className="ml-2 flex h-8 w-8 items-center justify-center rounded-[4px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                        aria-label="Close navigation menu"
                    >
                        <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                )}
            </div>

            <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-2.5 py-3" aria-label="Sidebar Navigation">
                {isAdmin && (
                    <Link
                        href={ctx === "ADMIN" ? "/client" : "/admin"}
                        onClick={() => setOpen(false)}
                        className="mb-2 flex min-h-[34px] items-center gap-2 rounded-[4px] border border-[var(--border-default)] px-2.5 text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                    >
                        <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="truncate">
                            {ctx === "ADMIN" ? "Client view" : "Admin view"}
                        </span>
                    </Link>
                )}

                <div className="px-2.5 pb-1.5 pt-1">
                    <span className="ch-overline">Navigation</span>
                </div>

                {routes.map((route) => {
                    const active =
                        pathname === route.href ||
                        (route.href !== "/client" && route.href !== "/admin" && pathname.startsWith(route.href));

                    return (
                        <Link
                            key={route.href}
                            href={route.href}
                            onClick={() => setOpen(false)}
                            className={cn(
                                "flex min-h-[36px] items-center gap-2.5 rounded-[4px] border px-2.5 text-[13px] font-medium transition-colors",
                                active
                                    ? "border-[var(--brand-primary)] bg-[var(--brand-tint)] font-semibold text-[var(--brand-primary)]"
                                    : "border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                            )}
                            aria-current={active ? "page" : undefined}
                        >
                            <route.icon
                                className={cn(
                                    "h-4 w-4 shrink-0",
                                    active ? "text-[var(--brand-primary)]" : "text-[var(--text-muted)]"
                                )}
                                strokeWidth={1.5}
                                aria-hidden="true"
                            />
                            <span className="truncate">{route.name}</span>
                        </Link>
                    );
                })}
            </nav>

            <div className="shrink-0 border-t border-[var(--border-default)] p-3">
                <div className="mb-3 flex items-center gap-2.5 px-1">
                    <div
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-[12px] font-semibold text-[var(--text-primary)]"
                        aria-hidden="true"
                    >
                        {user?.name?.[0]?.toUpperCase() ?? "U"}
                    </div>
                    <div className="min-w-0 flex-1">
                        <p className="truncate text-[12px] font-semibold text-[var(--text-primary)]">
                            {user?.name || "Client User"}
                        </p>
                        <p className="truncate font-mono text-[10px] text-[var(--text-muted)]">
                            {user?.email || user?.role || "Client"}
                        </p>
                    </div>
                </div>

                <button
                    onClick={() => signOut({ callbackUrl: "/login" })}
                    className="flex min-h-[34px] w-full items-center justify-center gap-2 rounded-[4px] border border-[var(--border-default)] px-3 text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--status-danger)] hover:bg-[var(--danger-tint)] hover:text-[var(--status-danger)]"
                    aria-label="Sign out of your account"
                >
                    <LogOut className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    <span>Sign out</span>
                </button>
            </div>
        </div>
    );

    return (
        <>
            {!open && (
                <button
                    onClick={() => setOpen(true)}
                    className="fixed left-3 top-3 z-[40] flex h-9 w-9 items-center justify-center rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] md:hidden"
                    aria-label="Open navigation menu"
                    aria-expanded="false"
                >
                    <Menu className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                </button>
            )}

            {open && (
                <div
                    onClick={() => setOpen(false)}
                    className="fixed inset-0 z-[80] bg-[rgba(11,15,23,0.72)] md:hidden"
                    aria-hidden="true"
                />
            )}

            <aside className="hidden h-full w-[240px] shrink-0 flex-col overflow-hidden border-r border-[var(--border-default)] md:flex">
                <SidebarContent />
            </aside>

            <div
                className={cn(
                    "fixed inset-y-0 left-0 z-[85] h-full w-[280px] max-w-[85vw] transform border-r border-[var(--border-default)] transition-transform duration-200 md:hidden",
                    open ? "translate-x-0" : "-translate-x-full"
                )}
                role="dialog"
                aria-modal="true"
                aria-label="Mobile Navigation Drawer"
            >
                <SidebarContent isMobile />
            </div>
        </>
    );
}
