"use client";

import { useState, useEffect, useRef, Fragment } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import {
    Menu,
    X,
    Sun,
    Moon,
    ChevronRight,
    ChevronDown,
    LogOut,
    Settings,
    Shield,
    Bell,
} from "lucide-react";
import Sidebar from "@/app/components/Sidebar";
import NotificationCenter from "@/app/components/notifications/NotificationCenter";
import { useTheme } from "@/app/components/ThemeProvider";
import { cn } from "@/app/components/ui/cn";

interface BreadcrumbSegment {
    label: string;
    href: string;
}

const SEGMENT_LABELS: Record<string, string> = {
    client: "Client",
    admin: "Admin",
    servers: "Servers",
    vps: "Server",
    settings: "Settings",
    notifications: "Notifications",
    "cluster-a": "Cluster A",
    "cluster-b": "Cluster B",
    analytics: "Analytics",
    users: "Users",
    mail: "Mail",
    send: "Send Mail",
    logs: "Mail Logs",
    console: "Console",
};

function buildBreadcrumbs(pathname: string): BreadcrumbSegment[] {
    const parts = pathname.split("/").filter(Boolean);
    if (parts.length === 0) return [{ label: "Dashboard", href: "/" }];

    const crumbs: BreadcrumbSegment[] = [];
    let currentPath = "";

    for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        currentPath += `/${part}`;
        const label =
            SEGMENT_LABELS[part] ??
            (part.length > 16 ? `${part.slice(0, 8)}...` : part.charAt(0).toUpperCase() + part.slice(1));
        crumbs.push({ label, href: currentPath });
    }

    return crumbs;
}

function formatRoleBadge(role?: string | null): string {
    if (role === "SUPER_ADMIN") return "Super Admin";
    if (role === "ADMIN") return "Admin";
    return "Client";
}

export default function DashboardShell({
    user,
    children,
}: {
    user: {
        name?: string | null;
        email?: string | null;
        role?: string | null;
    } | null;
    children: React.ReactNode;
}) {
    const pathname = usePathname();
    const { theme, toggleTheme } = useTheme();
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [mobileUserMenuOpen, setMobileUserMenuOpen] = useState(false);
    const [userMenuOpen, setUserMenuOpen] = useState(false);
    const [mounted, setMounted] = useState(false);
    const userMenuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        setMounted(true);
    }, []);

    useEffect(() => {
        setUserMenuOpen(false);
        setMobileUserMenuOpen(false);
        setMobileMenuOpen(false);
    }, [pathname]);

    useEffect(() => {
        if (!userMenuOpen) return;
        const handleOutside = (e: MouseEvent) => {
            if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
                setUserMenuOpen(false);
            }
        };
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") setUserMenuOpen(false);
        };
        document.addEventListener("mousedown", handleOutside);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("mousedown", handleOutside);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [userMenuOpen]);

    const breadcrumbs = buildBreadcrumbs(pathname);
    const isAdmin = user?.role === "ADMIN" || user?.role === "SUPER_ADMIN";
    const isAdminPath = pathname.startsWith("/admin");

    const mobileNavItems = isAdminPath
        ? [
              { label: "Overview", href: "/admin" },
              { label: "Users", href: "/admin/users" },
              { label: "Cluster A", href: "/admin/cluster-a" },
              { label: "Cluster B", href: "/admin/cluster-b" },
          ]
        : [
              { label: "Dashboard", href: "/client" },
              { label: "Servers", href: "/client/servers" },
              { label: "Settings", href: "/client/settings" },
          ];

    const isNavActive = (href: string) =>
        pathname === href ||
        (href !== "/client" && href !== "/admin" && pathname.startsWith(href));

    return (
        <div className="flex h-screen min-h-dvh overflow-hidden bg-canvas text-foreground">
            {/* Desktop Sidebar */}
            <Sidebar user={user} />

            <div className="relative flex flex-1 flex-col overflow-y-auto overflow-x-hidden">
                {/* ── Mobile Top Bar + Slide-Down Nav (VirtFusion 091932 / 092158) ── */}
                <header className="sticky top-0 z-30 shrink-0 border-b border-border bg-surface md:hidden">
                    <div className="flex h-14 items-center justify-between px-4">
                        <Link
                            href={isAdminPath ? "/admin" : "/client"}
                            className="text-[20px] font-normal tracking-tight text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6] rounded-sm"
                        >
                            CrateHost
                        </Link>

                        <button
                            type="button"
                            onClick={() => setMobileMenuOpen((prev) => !prev)}
                            className="flex h-9 w-10 items-center justify-center rounded-md border border-border-strong bg-transparent text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6]"
                            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
                            aria-expanded={mobileMenuOpen}
                        >
                            {mobileMenuOpen ? (
                                <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                            ) : (
                                <Menu className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                            )}
                        </button>
                    </div>

                    {/* Slide-Down Navigation Drawer */}
                    {mobileMenuOpen && (
                        <div className="border-t border-border/60 bg-surface px-4 pb-4 pt-2">
                            <nav aria-label="Mobile Navigation" className="flex flex-col gap-1">
                                {mobileNavItems.map((item) => {
                                    const active = isNavActive(item.href);
                                    return (
                                        <Link
                                            key={item.href}
                                            href={item.href}
                                            onClick={() => setMobileMenuOpen(false)}
                                            aria-current={active ? "page" : undefined}
                                            className={cn(
                                                "rounded-md px-3.5 py-2.5 text-[15px] transition-colors",
                                                active
                                                    ? "bg-primary-soft font-medium text-[#60a5fa]"
                                                    : "font-normal text-foreground/85 hover:bg-surface-hover hover:text-foreground"
                                            )}
                                        >
                                            {item.label}
                                        </Link>
                                    );
                                })}
                            </nav>

                            {/* User Profile Dropdown */}
                            <div className="mt-3 pt-1">
                                <button
                                    type="button"
                                    onClick={() => setMobileUserMenuOpen((prev) => !prev)}
                                    aria-expanded={mobileUserMenuOpen}
                                    className="inline-flex items-center gap-2.5 rounded-md border border-border-strong bg-surface-elevated px-3 py-2 text-[14px] font-normal text-foreground transition-colors hover:bg-surface-hover"
                                >
                                    <span
                                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-[#60a5fa]"
                                        aria-hidden="true"
                                    >
                                        {user?.name?.[0]?.toUpperCase() ?? "U"}
                                    </span>
                                    <span className="max-w-[160px] truncate">
                                        {user?.name || "Account"}
                                    </span>
                                    <ChevronDown
                                        className={cn(
                                            "h-4 w-4 text-muted-foreground transition-transform duration-150",
                                            mobileUserMenuOpen && "rotate-180"
                                        )}
                                        aria-hidden="true"
                                    />
                                </button>

                                {mobileUserMenuOpen && (
                                    <div className="mt-2 overflow-hidden rounded-md border border-border-strong bg-surface-elevated">
                                        <div className="border-b border-border px-3.5 py-2.5">
                                            <div className="flex items-center justify-between gap-2">
                                                <p className="truncate text-xs font-semibold text-foreground">
                                                    {user?.name || "Client User"}
                                                </p>
                                                <span className="shrink-0 rounded-sm border border-border bg-surface-sunken px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                                                    {formatRoleBadge(user?.role)}
                                                </span>
                                            </div>
                                            {user?.email && (
                                                <p className="mt-0.5 truncate font-mono text-[11px] text-subtle-foreground">
                                                    {user.email}
                                                </p>
                                            )}
                                        </div>

                                        <div className="p-1.5 space-y-0.5">
                                            <Link
                                                href="/client/notifications"
                                                onClick={() => setMobileMenuOpen(false)}
                                                className="flex h-9 items-center gap-2.5 rounded-sm px-2.5 text-[13px] text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
                                            >
                                                <Bell className="h-4 w-4 text-subtle-foreground" aria-hidden="true" />
                                                Notifications
                                            </Link>

                                            <Link
                                                href="/client/settings"
                                                onClick={() => setMobileMenuOpen(false)}
                                                className="flex h-9 items-center gap-2.5 rounded-sm px-2.5 text-[13px] text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
                                            >
                                                <Settings className="h-4 w-4 text-subtle-foreground" aria-hidden="true" />
                                                Account Settings
                                            </Link>

                                            <button
                                                type="button"
                                                onClick={toggleTheme}
                                                className="flex h-9 w-full items-center gap-2.5 rounded-sm px-2.5 text-[13px] text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
                                            >
                                                {mounted && theme === "light" ? (
                                                    <>
                                                        <Moon className="h-4 w-4 text-subtle-foreground" aria-hidden="true" />
                                                        Dark Mode
                                                    </>
                                                ) : (
                                                    <>
                                                        <Sun className="h-4 w-4 text-subtle-foreground" aria-hidden="true" />
                                                        Light Mode
                                                    </>
                                                )}
                                            </button>

                                            {isAdmin && (
                                                <Link
                                                    href={isAdminPath ? "/client" : "/admin"}
                                                    onClick={() => setMobileMenuOpen(false)}
                                                    className="flex h-9 items-center gap-2.5 rounded-sm px-2.5 text-[13px] text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
                                                >
                                                    <Shield className="h-4 w-4 text-subtle-foreground" aria-hidden="true" />
                                                    {isAdminPath ? "Client Portal" : "Admin Console"}
                                                </Link>
                                            )}
                                        </div>

                                        <div className="border-t border-border p-1.5">
                                            <button
                                                type="button"
                                                onClick={() => signOut({ callbackUrl: "/login" })}
                                                className="flex h-9 w-full items-center gap-2.5 rounded-sm px-2.5 text-[13px] font-medium text-status-stopped transition-colors hover:bg-status-stopped-bg"
                                            >
                                                <LogOut className="h-4 w-4" aria-hidden="true" />
                                                Sign out
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </header>

                {/* ── Desktop Header ── */}
                <header className="sticky top-0 z-30 hidden h-14 shrink-0 items-center justify-between border-b border-border bg-surface/95 px-6 backdrop-blur md:flex">
                    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px]">
                        {breadcrumbs.map((crumb, index) => {
                            const isLast = index === breadcrumbs.length - 1;
                            return (
                                <Fragment key={crumb.href}>
                                    {index > 0 && (
                                        <ChevronRight
                                            className="h-3.5 w-3.5 shrink-0 text-subtle-foreground"
                                            aria-hidden="true"
                                        />
                                    )}
                                    {isLast ? (
                                        <span className="truncate font-medium text-foreground">
                                            {crumb.label}
                                        </span>
                                    ) : (
                                        <Link
                                            href={crumb.href}
                                            className="truncate text-muted-foreground transition-colors hover:text-foreground"
                                        >
                                            {crumb.label}
                                        </Link>
                                    )}
                                </Fragment>
                            );
                        })}
                    </nav>

                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={toggleTheme}
                            className="flex h-9 w-9 items-center justify-center rounded-sm border border-border bg-surface text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            aria-label={mounted && theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
                            title={mounted && theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
                        >
                            {mounted && theme === "light" ? (
                                <Moon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                            ) : (
                                <Sun className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                            )}
                        </button>

                        <NotificationCenter />

                        {/* User Profile Menu */}
                        <div ref={userMenuRef} className="relative">
                            <button
                                type="button"
                                onClick={() => setUserMenuOpen((prev) => !prev)}
                                className={cn(
                                    "flex h-9 items-center gap-2 rounded-sm border border-border bg-surface px-2.5 text-left transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                                    userMenuOpen && "bg-surface-hover border-border-strong"
                                )}
                                aria-expanded={userMenuOpen}
                                aria-haspopup="menu"
                                aria-label="User account menu"
                            >
                                <span
                                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm bg-primary-soft text-[11px] font-semibold text-[#60a5fa]"
                                    aria-hidden="true"
                                >
                                    {user?.name?.[0]?.toUpperCase() ?? "U"}
                                </span>
                                <span className="max-w-[120px] truncate text-xs font-medium text-foreground">
                                    {user?.name || "Account"}
                                </span>
                                <ChevronDown
                                    className="h-3.5 w-3.5 text-subtle-foreground"
                                    aria-hidden="true"
                                />
                            </button>

                            {userMenuOpen && (
                                <div
                                    role="menu"
                                    aria-label="Account options"
                                    className="absolute right-0 top-full z-50 mt-2 w-60 overflow-hidden rounded-md border border-border-strong bg-surface-elevated shadow-sm"
                                >
                                    <div className="border-b border-border px-3.5 py-2.5">
                                        <div className="flex items-center justify-between gap-2">
                                            <p className="truncate text-xs font-semibold text-foreground">
                                                {user?.name || "Client User"}
                                            </p>
                                            <span className="shrink-0 rounded-sm bg-surface-sunken px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground border border-border">
                                                {formatRoleBadge(user?.role)}
                                            </span>
                                        </div>
                                        {user?.email && (
                                            <p className="mt-0.5 truncate font-mono text-[11px] text-subtle-foreground">
                                                {user.email}
                                            </p>
                                        )}
                                    </div>

                                    <div className="p-1.5">
                                        <Link
                                            href="/client/settings"
                                            role="menuitem"
                                            onClick={() => setUserMenuOpen(false)}
                                            className="flex h-8 items-center gap-2 rounded-sm px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
                                        >
                                            <Settings className="h-3.5 w-3.5 text-subtle-foreground" aria-hidden="true" />
                                            Account Settings
                                        </Link>

                                        {isAdmin && (
                                            <Link
                                                href={isAdminPath ? "/client" : "/admin"}
                                                role="menuitem"
                                                onClick={() => setUserMenuOpen(false)}
                                                className="flex h-8 items-center gap-2 rounded-sm px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
                                            >
                                                <Shield className="h-3.5 w-3.5 text-subtle-foreground" aria-hidden="true" />
                                                {isAdminPath ? "Client Portal" : "Admin Console"}
                                            </Link>
                                        )}
                                    </div>

                                    <div className="border-t border-border p-1.5">
                                        <button
                                            type="button"
                                            role="menuitem"
                                            onClick={() => signOut({ callbackUrl: "/login" })}
                                            className="flex h-8 w-full items-center gap-2 rounded-sm px-2.5 text-xs font-medium text-status-stopped transition-colors hover:bg-status-stopped-bg"
                                        >
                                            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                                            Sign out
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </header>

                <main className="w-full flex-1">
                    <div className="mx-auto w-full max-w-[1440px] p-4 sm:p-6">
                        {children}
                    </div>
                </main>
            </div>
        </div>
    );
}
