"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";
import {
    LayoutDashboard,
    FileText,
    Settings,
    Menu,
    X,
    Mail,
    BarChart3,
    Users,
    ArrowLeftRight,
    Server,
    Terminal,
    Cloud,
    Bell,
    type LucideIcon,
} from "lucide-react";
import { cn } from "@/app/components/ui/cn";
import { BrandWordmark } from "@/app/components/BrandLogo";

interface NavItem {
    name: string;
    icon: LucideIcon;
    href: string;
}

interface NavSection {
    label: string;
    items: NavItem[];
}

const clientSections: NavSection[] = [
    {
        label: "OVERVIEW",
        items: [
            { name: "Dashboard", icon: LayoutDashboard, href: "/client" },
        ],
    },
    {
        label: "INFRASTRUCTURE",
        items: [
            { name: "Servers", icon: Server, href: "/client/servers" },
        ],
    },
    {
        label: "ACCOUNT",
        items: [
            { name: "Notifications", icon: Bell, href: "/client/notifications" },
            { name: "Settings", icon: Settings, href: "/client/settings" },
        ],
    },
];

const adminSections: NavSection[] = [
    {
        label: "OVERVIEW",
        items: [
            { name: "Overview", icon: LayoutDashboard, href: "/admin" },
            { name: "Analytics", icon: BarChart3, href: "/admin/analytics" },
        ],
    },
    {
        label: "INFRASTRUCTURE",
        items: [
            { name: "Cluster A", icon: Server, href: "/admin/cluster-a" },
            { name: "Cluster B", icon: Cloud, href: "/admin/cluster-b" },
            { name: "Console", icon: Terminal, href: "/admin/console" },
        ],
    },
    {
        label: "ADMINISTRATION",
        items: [
            { name: "Users", icon: Users, href: "/admin/users" },
            { name: "Send Mail", icon: Mail, href: "/admin/mail/send" },
            { name: "Mail Logs", icon: FileText, href: "/admin/mail/logs" },
        ],
    },
];

function formatRoleLabel(role?: string): string {
    if (role === "SUPER_ADMIN") return "Super Admin";
    if (role === "ADMIN") return "Admin";
    return "Client";
}

interface SidebarProps {
    user: {
        name?: string | null;
        email?: string | null;
        role?: string | null;
    } | null;
    mobileOpen?: boolean;
    onMobileClose?: () => void;
}

export default function Sidebar({ user, mobileOpen, onMobileClose }: SidebarProps) {
    const pathname = usePathname();
    const isAdmin = user?.role === "ADMIN" || user?.role === "SUPER_ADMIN";
    const isAdminPath = pathname.startsWith("/admin");
    const ctx = isAdminPath ? "ADMIN" : "CLIENT";
    const sections = ctx === "ADMIN" ? adminSections : clientSections;

    const [internalOpen, setInternalOpen] = useState(false);
    const isControlled = typeof mobileOpen === "boolean";
    const open = isControlled ? mobileOpen : internalOpen;

    const closeDrawer = () => {
        if (onMobileClose) {
            onMobileClose();
        } else {
            setInternalOpen(false);
        }
    };

    useEffect(() => {
        closeDrawer();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [pathname]);

    useEffect(() => {
        if (!open) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") closeDrawer();
        };
        document.addEventListener("keydown", handleKeyDown);
        return () => document.removeEventListener("keydown", handleKeyDown);
        // eslint-disable-next-line react-hooks/exhaustive-deps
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
                "flex h-full flex-col bg-surface text-foreground",
                isMobile ? "w-full" : "w-[240px]"
            )}
        >
            {/* Brand Header */}
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4">
                <Link
                    href={ctx === "ADMIN" ? "/admin" : "/client"}
                    className="flex min-w-0 items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-sm"
                    aria-label="CrateHost home"
                >
                    <BrandWordmark />
                    <span className="sr-only">
                        {ctx === "ADMIN" ? "Admin Panel" : "Client Portal"}
                    </span>
                </Link>

                <div className="flex items-center gap-1.5">
                    <span className="rounded-sm bg-surface-sunken px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-subtle-foreground border border-border">
                        {ctx === "ADMIN" ? "Admin" : "Cloud"}
                    </span>

                    {isMobile && (
                        <button
                            type="button"
                            onClick={closeDrawer}
                            className="ml-1 flex h-8 w-8 items-center justify-center rounded-sm text-muted-foreground hover:bg-surface-hover hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            aria-label="Close navigation menu"
                        >
                            <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                    )}
                </div>
            </div>

            {/* Navigation */}
            <nav
                className="flex flex-1 flex-col gap-4 overflow-y-auto px-3 py-4"
                aria-label="Sidebar Navigation"
            >
                {isAdmin && (
                    <Link
                        href={ctx === "ADMIN" ? "/client" : "/admin"}
                        onClick={closeDrawer}
                        className="flex h-8 items-center justify-between gap-2 rounded-sm border border-border bg-surface-sunken px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                        <span className="flex items-center gap-2 truncate">
                            <ArrowLeftRight className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                            <span className="truncate">
                                {ctx === "ADMIN" ? "Switch to Client" : "Switch to Admin"}
                            </span>
                        </span>
                    </Link>
                )}

                {sections.map((section) => (
                    <div key={section.label} className="flex flex-col gap-1">
                        <div className="px-2.5 pb-1">
                            <span className="text-[11px] font-medium uppercase tracking-wider text-subtle-foreground">
                                {section.label}
                            </span>
                        </div>

                        {section.items.map((route) => {
                            const active =
                                pathname === route.href ||
                                (route.href !== "/client" &&
                                    route.href !== "/admin" &&
                                    pathname.startsWith(route.href));

                            return (
                                <Link
                                    key={route.href}
                                    href={route.href}
                                    onClick={closeDrawer}
                                    aria-current={active ? "page" : undefined}
                                    className={cn(
                                        "group relative flex h-9 items-center gap-2.5 rounded-sm px-2.5 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                                        active
                                            ? "bg-primary-soft font-medium text-[#60a5fa]"
                                            : "font-normal text-muted-foreground hover:bg-surface-hover hover:text-foreground"
                                    )}
                                >
                                    {active && (
                                        <span
                                            className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-r-full bg-[#3b82f6]"
                                            aria-hidden="true"
                                        />
                                    )}
                                    <route.icon
                                        className={cn(
                                            "h-4 w-4 shrink-0 transition-colors",
                                            active
                                                ? "text-[#60a5fa]"
                                                : "text-subtle-foreground group-hover:text-foreground"
                                        )}
                                        strokeWidth={1.75}
                                        aria-hidden="true"
                                    />
                                    <span className="truncate">{route.name}</span>
                                </Link>
                            );
                        })}
                    </div>
                ))}
            </nav>

            {/* Footer User Card */}
            <div className="shrink-0 border-t border-border p-3">
                <div className="flex items-center gap-2.5 rounded-sm bg-surface-sunken border border-border px-2.5 py-2">
                    <div
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm bg-primary-soft text-xs font-semibold text-primary"
                        aria-hidden="true"
                    >
                        {user?.name?.[0]?.toUpperCase() ?? "U"}
                    </div>
                    <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                            <p className="truncate text-xs font-medium text-foreground">
                                {user?.name || "Client User"}
                            </p>
                            <span className="shrink-0 rounded-sm bg-surface px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground border border-border">
                                {formatRoleLabel(user?.role ?? undefined)}
                            </span>
                        </div>
                        <p className="truncate font-mono text-[10px] text-subtle-foreground">
                            {user?.email || "Authenticated"}
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );

    return (
        <>
            {!isControlled && !open && (
                <button
                    type="button"
                    onClick={() => setInternalOpen(true)}
                    className="fixed left-3 top-2.5 z-40 flex h-9 w-9 items-center justify-center rounded-sm border border-border bg-surface text-muted-foreground hover:bg-surface-hover hover:text-foreground md:hidden"
                    aria-label="Open navigation menu"
                    aria-expanded="false"
                >
                    <Menu className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
            )}

            {open && (
                <div
                    onClick={closeDrawer}
                    className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px] md:hidden"
                    aria-hidden="true"
                />
            )}

            <aside className="hidden h-full w-[240px] shrink-0 flex-col overflow-hidden border-r border-border bg-surface md:flex">
                <SidebarContent />
            </aside>

            <div
                className={cn(
                    "fixed inset-y-0 left-0 z-50 h-full w-[260px] max-w-[85vw] transform border-r border-border bg-surface transition-transform duration-200 md:hidden",
                    open ? "translate-x-0" : "-translate-x-full pointer-events-none"
                )}
                role="dialog"
                aria-modal="true"
                aria-label="Mobile Navigation Drawer"
                aria-hidden={!open}
            >
                <SidebarContent isMobile />
            </div>
        </>
    );
}
