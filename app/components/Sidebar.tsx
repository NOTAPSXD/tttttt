"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { signOut } from "next-auth/react";
import {
    ActivityIcon,
    AdminShieldIcon,
    ArchiveIcon,
    BellIcon,
    BrowserIcon,
    ChartBarsIcon,
    CloseIcon,
    FileTextIcon,
    FingerprintIcon,
    GridIcon,
    KeyIcon,
    LayersIcon,
    LogoutIcon,
    MailIcon,
    MegaphoneIcon,
    MenuIcon,
    NodeMeshIcon,
    PanelLeftOpenIcon,
    ServerIcon,
    ServerStackIcon,
    SlidersIcon,
    TerminalIcon,
    UsersIcon,
    type AdminIconProps,
} from "@/app/components/icons/AdminIcons";
import { cn } from "@/app/components/ui/cn";
import { BrandWordmark } from "@/app/components/BrandLogo";

const COLLAPSE_STORAGE_KEY = "cratehost_sidebar_collapsed";

type AdminIcon = (props: AdminIconProps) => React.ReactNode;

interface NavItem {
    name: string;
    icon: AdminIcon;
    href: string;
    matchPrefix?: string[];
}

interface NavSection {
    label: string;
    items: NavItem[];
}

const computeSections: NavSection = {
    label: "Workspace",
    items: [
        { name: "Overview", icon: GridIcon, href: "/client" },
        {
            name: "Servers",
            icon: ServerStackIcon,
            href: "/client/servers",
            matchPrefix: ["/client/vps"],
        },
        { name: "SSH keys & cloud-init", icon: FingerprintIcon, href: "/client/ssh-keys" },
        { name: "API Keys", icon: TerminalIcon, href: "/client/api-keys" },
        { name: "Notifications", icon: BellIcon, href: "/client/notifications" },
        { name: "Settings", icon: SlidersIcon, href: "/client/settings" },
    ],
};

const adminSection: NavSection = {
    label: "Administration",
    items: [
        { name: "Admin Overview", icon: AdminShieldIcon, href: "/admin" },
        { name: "Cluster A", icon: ServerStackIcon, href: "/admin/cluster-a" },
        { name: "Cluster B", icon: BrowserIcon, href: "/admin/cluster-b" },
        { name: "Cluster C", icon: NodeMeshIcon, href: "/admin/cluster-c" },
        { name: "Removed Servers", icon: ArchiveIcon, href: "/admin/removed-servers" },
        { name: "Offerings", icon: LayersIcon, href: "/admin/offerings" },
        { name: "Users & Quotas", icon: UsersIcon, href: "/admin/users" },
        { name: "API Keys", icon: KeyIcon, href: "/admin/api-keys" },
        { name: "Events & Audit", icon: ActivityIcon, href: "/admin/events" },
        { name: "Analytics", icon: ChartBarsIcon, href: "/admin/analytics" },
        { name: "Announcements", icon: MegaphoneIcon, href: "/admin/announcements" },
        { name: "Send Mail", icon: MailIcon, href: "/admin/mail/send" },
        { name: "Mail Logs", icon: FileTextIcon, href: "/admin/mail/logs" },
        { name: "DB Console", icon: TerminalIcon, href: "/admin/console" },
    ],
};

function formatRoleLabel(role?: string | null): string {
    if (role === "SUPER_ADMIN") return "Super Admin";
    if (role === "ADMIN") return "Admin";
    if (role === "SUPPORT") return "Support";
    return "Client";
}

function isRouteActive(pathname: string, route: NavItem): boolean {
    if (pathname === route.href) return true;
    if (route.href !== "/client" && route.href !== "/admin") {
        if (pathname.startsWith(`${route.href}/`)) return true;
    }
    if (route.matchPrefix) {
        return route.matchPrefix.some(
            (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
        );
    }
    return false;
}

interface RailTip {
    label: string;
    top: number;
    left: number;
}

interface SidebarProps {
    user: {
        name?: string | null;
        email?: string | null;
        role?: string | null;
    } | null;
    mobileOpen?: boolean;
    onMobileClose?: () => void;
    collapsed?: boolean;
    onToggleCollapse?: () => void;
}

export default function Sidebar({
    user,
    mobileOpen,
    onMobileClose,
    collapsed: controlledCollapsed,
    onToggleCollapse,
}: SidebarProps) {
    const pathname = usePathname();
    const isStaff =
        user?.role === "ADMIN" ||
        user?.role === "SUPER_ADMIN" ||
        user?.role === "SUPPORT";
    const isAdminPath = pathname.startsWith("/admin");

    const [shortcuts, setShortcuts] = useState<{ id: string; name: string; ip: string }[]>([]);
    useEffect(() => {
        if (isAdminPath) return;
        const ctrl = new AbortController();
        const load = () =>
            fetch("/api/client/shortcuts", { signal: ctrl.signal })
                .then((res) => (res.ok ? res.json() : []))
                .then((rows) => setShortcuts(rows))
                .catch(() => {});
        void load();
        const timer = setInterval(load, 60000);
        return () => {
            clearInterval(timer);
            ctrl.abort();
        };
    }, [isAdminPath, user?.email, pathname]);

    const sections: NavSection[] =
        isAdminPath && isStaff
            ? [
                  adminSection,
                  { label: "Workspace", items: [{ name: "Client portal", href: "/client", icon: GridIcon }] },
              ]
            : [
                  { ...computeSections, items: computeSections.items.slice(0, 3) },
                  { label: "Account", items: computeSections.items.slice(3) },
              ];

    const [internalCollapsed, setInternalCollapsed] = useState(false);
    const isCollapsedControlled = typeof controlledCollapsed === "boolean";
    const collapsed = isCollapsedControlled ? controlledCollapsed : internalCollapsed;

    useEffect(() => {
        if (isCollapsedControlled) return;
        try {
            const stored = window.localStorage.getItem(COLLAPSE_STORAGE_KEY);
            if (stored === "true") setInternalCollapsed(true);
        } catch {
            // Ignore storage errors
        }
    }, [isCollapsedControlled]);

    const handleToggleCollapse = () => {
        if (onToggleCollapse) {
            onToggleCollapse();
            return;
        }
        setInternalCollapsed((prev) => {
            const next = !prev;
            try {
                window.localStorage.setItem(COLLAPSE_STORAGE_KEY, String(next));
            } catch {
                // Ignore storage errors
            }
            return next;
        });
    };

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

    /* ── Collapsed-rail tooltip (portalled so it is never clipped) ────── */
    const [railTip, setRailTip] = useState<RailTip | null>(null);
    const railTipRef = useRef<RailTip | null>(null);

    const showRailTip = (
        event: React.MouseEvent<HTMLElement> | React.FocusEvent<HTMLElement>,
        label: string
    ) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const tip = { label, top: rect.top + rect.height / 2, left: rect.right + 10 };
        railTipRef.current = tip;
        setRailTip(tip);
    };

    const hideRailTip = () => {
        railTipRef.current = null;
        setRailTip(null);
    };

    useEffect(() => {
        hideRailTip();
    }, [collapsed, pathname, open]);

    const railTipNode =
        railTip && typeof document !== "undefined"
            ? createPortal(
                  <div
                      className="ch-rail-tip"
                      style={{ top: railTip.top, left: railTip.left }}
                      role="tooltip"
                      aria-hidden="true"
                  >
                      {railTip.label}
                  </div>,
                  document.body
              )
            : null;

    const SidebarContent = ({
        isMobile,
        isIconCollapsed,
    }: {
        isMobile?: boolean;
        isIconCollapsed?: boolean;
    }) => (
        <div className="flex h-full w-full flex-col bg-[var(--sidebar-background)] text-foreground">
            {/* Brand Header */}
            <div
                className={cn(
                    "flex h-16 shrink-0 items-center border-b border-border",
                    isIconCollapsed ? "justify-center px-2" : "justify-between px-3.5"
                )}
            >
                <Link
                    href={isAdminPath ? "/admin" : "/client"}
                    className="flex min-w-0 items-center gap-2 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    aria-label="CrateHost home"
                    title="CrateHost"
                >
                    <BrandWordmark collapsed={isIconCollapsed} />
                </Link>

                {isMobile && !isIconCollapsed && (
                    <button
                        type="button"
                        onClick={closeDrawer}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        aria-label="Close navigation menu"
                    >
                        <CloseIcon size={16} />
                    </button>
                )}
            </div>

            {/* Navigation */}
            <nav
                className={cn(
                    "flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overflow-x-hidden py-4",
                    isIconCollapsed ? "px-2" : "px-2.5"
                )}
                aria-label="Sidebar Navigation"
            >
                {sections.map((section, idx) => (
                    <div key={section.label} className="flex flex-col gap-1">
                        {isIconCollapsed ? (
                            idx > 0 && (
                                <div
                                    className="mx-auto my-1.5 h-px w-6 bg-border"
                                    aria-hidden="true"
                                />
                            )
                        ) : (
                            <div className="flex items-center gap-2 px-2.5 pb-1 pt-0.5">
                                <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-subtle-foreground">
                                    {section.label}
                                </span>
                                <span
                                    className="h-px flex-1 bg-border/70"
                                    aria-hidden="true"
                                />
                            </div>
                        )}

                        {section.items.map((route) => {
                            const active = isRouteActive(pathname, route);
                            const Icon = route.icon;

                            return (
                                <Link
                                    key={route.href}
                                    href={route.href}
                                    onClick={closeDrawer}
                                    aria-label={isIconCollapsed ? route.name : undefined}
                                    aria-current={active ? "page" : undefined}
                                    onMouseEnter={
                                        isIconCollapsed
                                            ? (e) => showRailTip(e, route.name)
                                            : undefined
                                    }
                                    onMouseLeave={isIconCollapsed ? hideRailTip : undefined}
                                    onFocus={
                                        isIconCollapsed
                                            ? (e) => showRailTip(e, route.name)
                                            : undefined
                                    }
                                    onBlur={isIconCollapsed ? hideRailTip : undefined}
                                    className={cn(
                                        "group relative flex items-center rounded-lg text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                                        isIconCollapsed
                                            ? "mx-auto h-10 w-10 justify-center px-0"
                                            : "h-11 gap-3 px-3",
                                        active
                                            ? cn(
                                                  "ch-nav-active",
                                                  isIconCollapsed && "ch-rail-active"
                                              )
                                            : "font-normal text-muted-foreground hover:bg-surface-hover/70 hover:text-foreground"
                                    )}
                                >
                                    <Icon
                                        size={18}
                                        className={cn(
                                            "shrink-0 transition-transform duration-150 group-hover:scale-105",
                                            active
                                                ? "text-[color:var(--ch-accent,#ff6b00)]"
                                                : cn(
                                                      "text-subtle-foreground group-hover:text-foreground",
                                                      isIconCollapsed && "text-muted-foreground"
                                                  )
                                        )}
                                        aria-hidden="true"
                                    />
                                    {!isIconCollapsed && (
                                        <span className="min-w-0 truncate">{route.name}</span>
                                    )}
                                </Link>
                            );
                        })}
                    </div>
                ))}

                {!isAdminPath && !isIconCollapsed && shortcuts.length > 0 && (
                    <div className="space-y-1 border-t border-border pt-4">
                        <div className="flex items-center gap-2 px-2.5 pb-1.5">
                            <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-subtle-foreground">
                                Your servers
                            </span>
                            <span className="h-px flex-1 bg-border/70" aria-hidden="true" />
                            <span className="ch-readout text-[11px] text-subtle-foreground">
                                {shortcuts.length}
                            </span>
                        </div>
                        {shortcuts.map((s) => (
                            <Link
                                key={s.id}
                                prefetch={false}
                                href={"/client/servers/" + s.id}
                                onClick={closeDrawer}
                                aria-current={
                                    pathname === "/client/servers/" + s.id ? "page" : undefined
                                }
                                className="flex items-center gap-3 rounded-lg px-3 py-2 text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground aria-[current=page]:bg-surface-hover aria-[current=page]:text-foreground"
                            >
                                <ServerIcon size={17} className="shrink-0" />
                                <span className="min-w-0">
                                    <span className="block truncate text-[13px] font-medium">
                                        {s.name}
                                    </span>
                                    {s.ip && (
                                        <span className="ch-readout block truncate text-[11px] opacity-75">
                                            {s.ip}
                                        </span>
                                    )}
                                </span>
                            </Link>
                        ))}
                    </div>
                )}
            </nav>

            {/* Footer User Card + Quick Sign Out */}
            <div
                className={cn(
                    "shrink-0 border-t border-border/70",
                    isIconCollapsed ? "flex flex-col items-center gap-2 p-2.5" : "p-2.5"
                )}
            >
                {isIconCollapsed ? (
                    <>
                        <button
                            type="button"
                            onClick={handleToggleCollapse}
                            className="flex h-8 w-8 items-center justify-center rounded-md text-subtle-foreground transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            aria-label="Expand sidebar"
                            title="Expand sidebar"
                        >
                            <PanelLeftOpenIcon size={16} />
                        </button>
                        <div
                            className="flex h-8 w-8 items-center justify-center rounded-md border border-border/60 bg-surface-hover text-xs font-semibold text-foreground"
                            title={`${user?.name || "Client User"} (${isAdminPath ? formatRoleLabel(user?.role) : "Client"})`}
                        >
                            {user?.name?.[0]?.toUpperCase() ?? "U"}
                        </div>
                        <button
                            type="button"
                            onClick={() => signOut({ callbackUrl: "/login" })}
                            className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-status-stopped-bg hover:text-status-stopped focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            aria-label="Sign out"
                            title="Sign out"
                        >
                            <LogoutIcon size={16} />
                        </button>
                    </>
                ) : (
                    <div className="flex items-center gap-2.5 rounded-lg border border-border/60 bg-surface-hover/40 px-2.5 py-2">
                        <div
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border/60 bg-surface-hover text-xs font-semibold text-foreground"
                            aria-hidden="true"
                        >
                            {user?.name?.[0]?.toUpperCase() ?? "U"}
                        </div>
                        <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                                <p className="min-w-0 truncate text-xs font-medium text-foreground">
                                    {user?.name || "Client User"}
                                </p>
                                <span className="shrink-0 rounded-sm border border-border bg-surface px-1.5 py-0.5 text-[9px] font-medium text-muted-foreground">
                                    {isAdminPath ? formatRoleLabel(user?.role) : "Client"}
                                </span>
                            </div>
                            <p className="ch-readout truncate text-[10px] text-subtle-foreground">
                                {user?.email || "Authenticated"}
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => signOut({ callbackUrl: "/login" })}
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-status-stopped-bg hover:text-status-stopped focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            aria-label="Sign out"
                            title="Sign out"
                        >
                            <LogoutIcon size={14} />
                        </button>
                    </div>
                )}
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
                    <MenuIcon size={16} />
                </button>
            )}

            {open && (
                <div
                    onClick={closeDrawer}
                    className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px] md:hidden"
                    aria-hidden="true"
                />
            )}

            <aside
                className={cn(
                    "hidden h-full shrink-0 flex-col overflow-hidden bg-[var(--sidebar-background)] transition-[width] duration-200 ease-out md:flex",
                    collapsed ? "w-[64px]" : "w-[248px]"
                )}
            >
                <SidebarContent isIconCollapsed={collapsed} />
            </aside>

            {/* Mobile drawer — slides in from the left edge */}
            <div
                className={cn(
                    "fixed inset-y-0 left-0 z-50 h-full w-[272px] max-w-[84vw] overflow-hidden border-r border-border bg-[var(--sidebar-background)] shadow-2xl transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] md:hidden",
                    open ? "translate-x-0" : "-translate-x-full pointer-events-none"
                )}
                role="dialog"
                aria-modal="true"
                aria-label="Mobile Navigation Drawer"
                aria-hidden={!open}
            >
                <SidebarContent isMobile />
            </div>

            {railTipNode}
        </>
    );
}
