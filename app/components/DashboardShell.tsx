"use client";

import { useState, useEffect, useRef, Fragment } from "react";
import Link from "next/link";
import { BrandWordmark } from "./BrandLogo";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import {
    AdminShieldIcon,
    ChevronDownIcon,
    ChevronRightIcon,
    LogoutIcon,
    MenuIcon,
    PanelLeftIcon,
    SearchIcon,
    SlidersIcon,
} from "@/app/components/icons/AdminIcons";
import Sidebar from "@/app/components/Sidebar";
import NotificationCenter from "@/app/components/notifications/NotificationCenter";
import CommandPalette from "@/app/components/CommandPalette";
import AnnouncementBanner from "@/app/components/AnnouncementBanner";
import { ThemeToggle } from "@/app/components/ThemeProvider";
import { cn } from "@/app/components/ui/cn";

interface BreadcrumbSegment {
    label: string;
    href: string;
}

const COLLAPSE_STORAGE_KEY = "cratehost_sidebar_collapsed";

const SEGMENT_LABELS: Record<string, string> = {
    client: "Cloud console",
    admin: "Administration",
    servers: "Servers",
    vps: "Instance",
    "ssh-keys": "SSH Keys & Cloud-Init",
    settings: "Settings",
    notifications: "Notifications",
    "cluster-a": "Cluster A",
    "cluster-b": "Cluster B",
    "cluster-c": "Cluster C",
    "removed-servers": "Removed Servers",
    offerings: "Offerings",
    analytics: "Analytics",
    events: "Events & Audit",
    announcements: "Announcements",
    users: "Users & Quotas",
    mail: "Mail",
    send: "Send Mail",
    logs: "Mail Logs",
    console: "DB Console",
};

function buildBreadcrumbs(pathname: string): BreadcrumbSegment[] {
    const parts = pathname.split("/").filter(Boolean);
    if (parts.length === 0) return [{ label: "Overview", href: "/" }];

    const crumbs: BreadcrumbSegment[] = [];
    let currentPath = "";

    for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        currentPath += `/${part}`;
        const label =
            SEGMENT_LABELS[part] ??
            (part.length > 16 ? "Server controls" : part.charAt(0).toUpperCase() + part.slice(1));
        crumbs.push({ label, href: currentPath });
    }

    return crumbs;
}

function formatRoleBadge(role?: string | null): string {
    if (role === "SUPER_ADMIN") return "Super Admin";
    if (role === "ADMIN") return "Admin";
    if (role === "SUPPORT") return "Support";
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
    const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
    const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
    const [commandOpen, setCommandOpen] = useState(false);
    const [userMenuOpen, setUserMenuOpen] = useState(false);
    const userMenuRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        try {
            const stored = window.localStorage.getItem(COLLAPSE_STORAGE_KEY);
            if (stored === "true") setSidebarCollapsed(true);
        } catch {
            // Ignore storage errors
        }
    }, []);

    const toggleSidebarCollapse = () => {
        setSidebarCollapsed((prev) => {
            const next = !prev;
            try {
                window.localStorage.setItem(COLLAPSE_STORAGE_KEY, String(next));
            } catch {
                // Ignore storage errors
            }
            return next;
        });
    };

    useEffect(() => {
        setUserMenuOpen(false);
        setMobileDrawerOpen(false);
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
    const isStaff =
        user?.role === "ADMIN" ||
        user?.role === "SUPER_ADMIN" ||
        user?.role === "SUPPORT";
    const isAdminPath = pathname.startsWith("/admin");
    // The customer console shares the machined chassis with the admin
    // surface so both halves of the product read as one machine.
    const chassisScope = isAdminPath ? "ch-admin-scope" : "ch-client-scope";

    return (
        <div
            className={cn(
                "flex h-screen min-h-dvh overflow-hidden bg-[var(--sidebar-background)] text-foreground",
                chassisScope
            )}
        >
            {/* Sidebar (Desktop collapsible + Mobile Drawer) */}
            <Sidebar
                user={user}
                mobileOpen={mobileDrawerOpen}
                onMobileClose={() => setMobileDrawerOpen(false)}
                collapsed={sidebarCollapsed}
                onToggleCollapse={toggleSidebarCollapse}
            />

            <div
                className={cn(
                    "relative flex min-h-[calc(100svh-1rem)] flex-1 flex-col overflow-hidden bg-canvas md:border-l md:border-border",
                    "ch-chassis-grid"
                )}
            >
                {/* ── Mobile Sticky Header ── */}
                <header className="flex h-14 shrink-0 items-center justify-between border-b border-border/60 bg-canvas/95 px-4 backdrop-blur md:hidden">
                    <div className="flex items-center gap-2.5">
                        <button
                            type="button"
                            onClick={() => setMobileDrawerOpen(true)}
                            className="flex h-8 w-8 items-center justify-center rounded-md border border-border bg-surface-sunken text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            aria-label="Open navigation menu"
                        >
                            <MenuIcon size={16} aria-hidden="true" />
                        </button>
                        <Link
                            href={isAdminPath ? "/admin" : "/client"}
                            className="text-[15px] font-semibold tracking-tight text-foreground"
                        >
                            <BrandWordmark />
                        </Link>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setCommandOpen(true)}
                            className="flex h-8 w-8 items-center justify-center rounded-md border border-border bg-surface-sunken text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            aria-label="Open command palette"
                        >
                            <SearchIcon size={16} aria-hidden="true" />
                        </button>
                        <ThemeToggle />
                        <NotificationCenter />
                    </div>
                </header>

                {/* ── Desktop Header (h-14) ── */}
                <header className="hidden h-16 shrink-0 items-center justify-between gap-3 border-b border-border bg-surface/90 px-6 backdrop-blur md:flex">
                    <div className="flex min-w-0 items-center gap-3">
                        <button
                            type="button"
                            onClick={toggleSidebarCollapse}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                            title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                        >
                            <PanelLeftIcon size={16} aria-hidden="true" />
                        </button>

                        <div className="h-4 w-px shrink-0 bg-border" aria-hidden="true" />

                        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px]">
                            {breadcrumbs.map((crumb, index) => {
                                const isLast = index === breadcrumbs.length - 1;
                                return (
                                    <Fragment key={crumb.href}>
                                        {index > 0 && (
                                            <ChevronRightIcon
                                                size={14}
                                                className="shrink-0 text-subtle-foreground"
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
                    </div>

                    <div className="flex items-center gap-2">
                        {/* Command Palette Trigger */}
                        <button
                            type="button"
                            onClick={() => setCommandOpen(true)}
                            className="flex h-9 items-center gap-2.5 rounded-lg border border-border bg-canvas px-3 lg:w-60 text-xs text-muted-foreground transition-colors hover:border-border-strong hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            aria-label="Search commands and instances"
                        >
                            <SearchIcon size={14} className="text-subtle-foreground" aria-hidden="true" />
                            <span className="hidden flex-1 text-left lg:inline">Search or jump to…</span>
                            <kbd className="rounded-sm border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] text-subtle-foreground">
                                Ctrl K
                            </kbd>
                        </button>

                        <ThemeToggle />

                        <NotificationCenter />

                        {/* User Profile Menu */}
                        <div ref={userMenuRef} className="relative">
                            <button
                                type="button"
                                onClick={() => setUserMenuOpen((prev) => !prev)}
                                className={cn(
                                    "flex h-8 items-center gap-2 rounded-sm border border-border bg-surface px-2 text-left transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                                    userMenuOpen && "border-border-strong bg-surface-hover"
                                )}
                                aria-expanded={userMenuOpen}
                                aria-haspopup="menu"
                                aria-label="User account menu"
                            >
                                <span
                                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-sm border border-border/60 bg-surface-hover text-[11px] font-semibold text-foreground"
                                    aria-hidden="true"
                                >
                                    {user?.name?.[0]?.toUpperCase() ?? "U"}
                                </span>
                                <span className="max-w-[120px] truncate text-xs font-medium text-foreground">
                                    {user?.name || "Account"}
                                </span>
                                <ChevronDownIcon
                                    size={14}
                                    className="text-subtle-foreground"
                                    aria-hidden="true"
                                />
                            </button>

                            {userMenuOpen && (
                                <div
                                    role="menu"
                                    aria-label="Account options"
                                    className="absolute right-0 top-full z-50 mt-2 w-60 overflow-hidden rounded-md border border-border-strong bg-surface-elevated shadow-lg"
                                >
                                    <div className="border-b border-border px-3.5 py-2.5">
                                        <div className="flex items-center justify-between gap-2">
                                            <p className="truncate text-xs font-semibold text-foreground">
                                                {user?.name || "Client User"}
                                            </p>
                                            <span className="shrink-0 rounded-sm border border-border bg-surface-sunken px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                                                {isAdminPath ? formatRoleBadge(user?.role) : "Client"}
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
                                            <SlidersIcon size={14} className="text-subtle-foreground" aria-hidden="true" />
                                            Account Settings
                                        </Link>

                                        {isStaff && isAdminPath && (
                                            <Link
                                                href={isAdminPath ? "/client" : "/admin"}
                                                role="menuitem"
                                                onClick={() => setUserMenuOpen(false)}
                                                className="flex h-8 items-center gap-2 rounded-sm px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
                                            >
                                                <AdminShieldIcon size={14} className="text-subtle-foreground" aria-hidden="true" />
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
                                            <LogoutIcon size={14} aria-hidden="true" />
                                            Sign out
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </header>

                <div className="flex flex-1 flex-col overflow-y-auto overflow-x-hidden">
                    {/* System Announcement Banner */}
                    <AnnouncementBanner />

                    {/* Main Page Content */}
                    <main key={pathname} className="t-page-enter w-full flex-1">
                        <div className="mx-auto w-full max-w-[1480px] p-4 sm:p-6 xl:p-8">
                            {children}
                        </div>
                    </main>
                </div>
            </div>

            {/* Global Command Palette (Ctrl K / ⌘J) */}
            <CommandPalette
                open={commandOpen}
                onOpenChange={setCommandOpen}
                userRole={isAdminPath ? user?.role : "CLIENT"}
            />
        </div>
    );
}
