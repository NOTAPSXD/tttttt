"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import {
    Activity,
    BarChart3,
    Bell,
    Cloud,
    FileText,
    KeyRound,
    Layers,
    LayoutDashboard,
    LogOut,
    Mail,
    Megaphone,
    Moon,
    Search,
    Server,
    Settings,
    Shield,
    Sun,
    Terminal,
    Users,
    type LucideIcon,
} from "lucide-react";
import { useTheme } from "@/app/components/ThemeProvider";
import { cn } from "@/app/components/ui/cn";

interface ServerResult {
    id: string;
    name: string;
    ip: string | null;
    status: string;
    tone: string;
    location?: string;
}

interface PaletteItem {
    id: string;
    group: string;
    label: string;
    subtitle?: string;
    keywords?: string;
    icon: LucideIcon;
    badge?: string;
    tone?: string;
    onSelect: () => void;
}

interface CommandPaletteProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    userRole?: string | null;
}

export default function CommandPalette({ open, onOpenChange, userRole }: CommandPaletteProps) {
    const router = useRouter();
    const { theme, toggleTheme } = useTheme();
    const [query, setQuery] = useState("");
    const [servers, setServers] = useState<ServerResult[]>([]);
    const [loadingServers, setLoadingServers] = useState(false);
    const [selectedIndex, setSelectedIndex] = useState(0);
    const inputRef = useRef<HTMLInputElement>(null);
    const hasFetchedRef = useRef(false);

    const isStaff =
        userRole === "ADMIN" || userRole === "SUPER_ADMIN";

    // Global Cmd/Ctrl+K and Cmd/Ctrl+J shortcut
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && (e.key.toLowerCase() === "k" || e.key.toLowerCase() === "j")) {
                e.preventDefault();
                onOpenChange(!open);
            } else if (e.key === "Escape" && open) {
                e.preventDefault();
                onOpenChange(false);
            }
        };
        document.addEventListener("keydown", handleKeyDown);
        return () => document.removeEventListener("keydown", handleKeyDown);
    }, [open, onOpenChange]);

    // Focus input & fetch live servers when opened
    useEffect(() => {
        if (!open) {
            hasFetchedRef.current=false;
            setQuery("");
            setSelectedIndex(0);
            return;
        }

        const timer = window.setTimeout(() => inputRef.current?.focus(), 10);

        if (!isStaff && !hasFetchedRef.current) {
            setLoadingServers(true);
            fetch("/api/client/stats")
                .then((res) => (res.ok ? res.json() : null))
                .then((data) => {
                    if (data && Array.isArray(data.servers)) {
                        setServers(data.servers.filter((s:ServerResult)=>s.status!=="VERIFYING"));
                        hasFetchedRef.current = true;
                    }
                })
                .catch(() => {
                    // Ignore fetch errors in command palette
                })
                .finally(() => setLoadingServers(false));
        }

        return () => window.clearTimeout(timer);
    }, [open,isStaff]);

    const navigate = useCallback(
        (href: string) => {
            onOpenChange(false);
            router.push(href);
        },
        [onOpenChange, router]
    );

    const allItems = useMemo<PaletteItem[]>(() => {
        const serverItems: PaletteItem[] = servers.map((srv) => ({
            id: `server-${srv.id}`,
            group: "Instances",
            label: srv.name,
            subtitle: [srv.ip, srv.location].filter(Boolean).join(" • ") || "Virtual Server",
            keywords: `${srv.name} ${srv.ip ?? ""} ${srv.status} ${srv.location ?? ""}`,
            icon: Server,
            badge: srv.status,
            tone: srv.tone,
            onSelect: () => navigate(`/client/vps/${srv.id}`),
        }));

        const clientRoutes: PaletteItem[] = [
            {
                id: "nav-client-overview",
                group: "Compute & Cloud",
                label: "Overview",
                subtitle: "/client",
                keywords: "dashboard home client overview",
                icon: LayoutDashboard,
                onSelect: () => navigate("/client"),
            },
            {
                id: "nav-client-servers",
                group: "Compute & Cloud",
                label: "Instances",
                subtitle: "/client/servers",
                keywords: "servers vps instances compute",
                icon: Server,
                onSelect: () => navigate("/client/servers"),
            },
            {
                id: "nav-client-ssh-keys",
                group: "Compute & Cloud",
                label: "SSH Keys & Cloud-Init",
                subtitle: "/client/ssh-keys",
                keywords: "ssh keys cloud-init userdata",
                icon: KeyRound,
                onSelect: () => navigate("/client/ssh-keys"),
            },
            {
                id: "nav-client-notifications",
                group: "Compute & Cloud",
                label: "Notifications",
                subtitle: "/client/notifications",
                keywords: "alerts notifications inbox",
                icon: Bell,
                onSelect: () => navigate("/client/notifications"),
            },
            {
                id: "nav-client-settings",
                group: "Compute & Cloud",
                label: "Settings",
                subtitle: "/client/settings",
                keywords: "account profile security 2fa settings",
                icon: Settings,
                onSelect: () => navigate("/client/settings"),
            },
        ];

        const adminRoutes: PaletteItem[] = isStaff
            ? [
                  {
                      id: "nav-admin-overview",
                      group: "Administration",
                      label: "Admin Overview",
                      subtitle: "/admin",
                      keywords: "admin overview panel",
                      icon: Shield,
                      onSelect: () => navigate("/admin"),
                  },
                  {
                      id: "nav-admin-cluster-a",
                      group: "Administration",
                      label: "Cluster A",
                      subtitle: "/admin/cluster-a",
                      keywords: "cluster a hypervisor nodes",
                      icon: Server,
                      onSelect: () => navigate("/admin/cluster-a"),
                  },
                  {
                      id: "nav-admin-cluster-b",
                      group: "Administration",
                      label: "Cluster B",
                      subtitle: "/admin/cluster-b",
                      keywords: "cluster b cloud",
                      icon: Cloud,
                      onSelect: () => navigate("/admin/cluster-b"),
                  },
                  {
                      id:"nav-removed", group:"Administration",label:"Removed Servers",subtitle:"/admin/removed-servers",keywords:"restore archive",icon:Server,onSelect:()=>navigate("/admin/removed-servers"),
                  },
                  {
                      id: "nav-admin-offerings",
                      group: "Administration",
                      label: "Offerings",
                      subtitle: "/admin/offerings",
                      keywords: "offerings plans compute packages",
                      icon: Layers,
                      onSelect: () => navigate("/admin/offerings"),
                  },
                  {
                      id: "nav-admin-users",
                      group: "Administration",
                      label: "Users & Quotas",
                      subtitle: "/admin/users",
                      keywords: "users quotas accounts permissions",
                      icon: Users,
                      onSelect: () => navigate("/admin/users"),
                  },
                  {
                      id: "nav-admin-events",
                      group: "Administration",
                      label: "Events & Audit",
                      subtitle: "/admin/events",
                      keywords: "events audit logs history",
                      icon: Activity,
                      onSelect: () => navigate("/admin/events"),
                  },
                  {
                      id: "nav-admin-analytics",
                      group: "Administration",
                      label: "Analytics",
                      subtitle: "/admin/analytics",
                      keywords: "analytics metrics charts",
                      icon: BarChart3,
                      onSelect: () => navigate("/admin/analytics"),
                  },
                  {
                      id: "nav-admin-announcements",
                      group: "Administration",
                      label: "Announcements",
                      subtitle: "/admin/announcements",
                      keywords: "announcements notices banners",
                      icon: Megaphone,
                      onSelect: () => navigate("/admin/announcements"),
                  },
                  {
                      id: "nav-admin-mail-send",
                      group: "Administration",
                      label: "Send Mail",
                      subtitle: "/admin/mail/send",
                      keywords: "send email mail broadcast",
                      icon: Mail,
                      onSelect: () => navigate("/admin/mail/send"),
                  },
                  {
                      id: "nav-admin-mail-logs",
                      group: "Administration",
                      label: "Mail Logs",
                      subtitle: "/admin/mail/logs",
                      keywords: "mail logs delivery",
                      icon: FileText,
                      onSelect: () => navigate("/admin/mail/logs"),
                  },
                  {
                      id: "nav-admin-console",
                      group: "Administration",
                      label: "DB Console",
                      subtitle: "/admin/console",
                      keywords: "db database console",
                      icon: Terminal,
                      onSelect: () => navigate("/admin/console"),
                  },
              ]
            : [];

        const actions: PaletteItem[] = [
            {
                id: "action-toggle-theme",
                group: "Actions",
                label: theme === "light" ? "Switch to Dark Mode" : "Switch to Light Mode",
                subtitle: "Toggle appearance theme",
                keywords: "theme dark light mode appearance",
                icon: theme === "light" ? Moon : Sun,
                onSelect: () => {
                    toggleTheme();
                    onOpenChange(false);
                },
            },
            {
                id: "action-sign-out",
                group: "Actions",
                label: "Sign Out",
                subtitle: "End current session",
                keywords: "logout sign out exit",
                icon: LogOut,
                onSelect: () => {
                    onOpenChange(false);
                    signOut({ callbackUrl: "/login" });
                },
            },
        ];

        if (isStaff) return [...adminRoutes, {
            id:"nav-admin-cluster-c", group:"Administration", label:"Cluster C", subtitle:"/admin/cluster-c",
            keywords:"cluster c vm3", icon:Server, onSelect:()=>navigate("/admin/cluster-c"),
        }, ...actions];
        return [...serverItems, ...clientRoutes, ...actions];
    }, [servers, isStaff, theme, toggleTheme, navigate, onOpenChange]);

    const filteredItems = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return allItems;
        return allItems.filter(
            (item) =>
                item.label.toLowerCase().includes(q) ||
                (item.subtitle?.toLowerCase().includes(q) ?? false) ||
                (item.keywords?.toLowerCase().includes(q) ?? false) ||
                item.group.toLowerCase().includes(q)
        );
    }, [allItems, query]);

    useEffect(() => {
        setSelectedIndex(0);
    }, [query]);

    const grouped = useMemo(() => {
        const map = new Map<string, PaletteItem[]>();
        for (const item of filteredItems) {
            const list = map.get(item.group) ?? [];
            list.push(item);
            map.set(item.group, list);
        }
        return Array.from(map.entries());
    }, [filteredItems]);

    const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (filteredItems.length === 0) return;
        if (e.key === "ArrowDown") {
            e.preventDefault();
            setSelectedIndex((prev) => (prev + 1) % filteredItems.length);
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setSelectedIndex((prev) => (prev - 1 + filteredItems.length) % filteredItems.length);
        } else if (e.key === "Enter") {
            e.preventDefault();
            filteredItems[selectedIndex]?.onSelect();
        }
    };

    if (!open) return null;

    let flatIndex = -1;

    return (
        <div
            className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-4 pt-[12vh] backdrop-blur-[2px]"
            onClick={() => onOpenChange(false)}
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
        >
            <div
                className="w-full max-w-lg overflow-hidden rounded-lg border border-border-strong bg-surface-elevated shadow-2xl"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Search Input */}
                <div className="flex items-center gap-2.5 border-b border-border px-3.5 py-2.5">
                    <Search className="h-4 w-4 shrink-0 text-subtle-foreground" aria-hidden="true" />
                    <input
                        ref={inputRef}
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={handleInputKeyDown}
                        placeholder="Search instances, routes, or actions..."
                        aria-label="Search commands"
                        className="h-7 w-full bg-transparent text-sm text-foreground placeholder:text-subtle-foreground focus:outline-none"
                    />
                    <kbd className="hidden shrink-0 rounded-sm border border-border bg-surface-sunken px-1.5 py-0.5 font-mono text-[10px] text-subtle-foreground sm:inline-block">
                        ESC
                    </kbd>
                </div>

                {/* Results */}
                <div className="max-h-[360px] overflow-y-auto p-1.5">
                    {loadingServers && servers.length === 0 && (
                        <div className="px-3 py-2 text-[11px] text-subtle-foreground">
                            Loading instances...
                        </div>
                    )}

                    {filteredItems.length === 0 ? (
                        <div className="py-10 text-center text-xs text-muted-foreground">
                            No matching instances, routes, or actions found.
                        </div>
                    ) : (
                        grouped.map(([groupName, items]) => (
                            <div key={groupName} className="mb-1.5 last:mb-0">
                                <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-subtle-foreground">
                                    {groupName}
                                </div>
                                {items.map((item) => {
                                    flatIndex += 1;
                                    const currentIdx = flatIndex;
                                    const isSelected = currentIdx === selectedIndex;

                                    return (
                                        <button
                                            key={item.id}
                                            type="button"
                                            onMouseEnter={() => setSelectedIndex(currentIdx)}
                                            onClick={item.onSelect}
                                            className={cn(
                                                "flex w-full items-center justify-between gap-3 rounded-sm px-2.5 py-2 text-left transition-colors",
                                                isSelected
                                                    ? "bg-surface-hover text-foreground"
                                                    : "text-muted-foreground hover:bg-surface-hover hover:text-foreground"
                                            )}
                                        >
                                            <div className="flex min-w-0 items-center gap-2.5">
                                                <item.icon
                                                    className={cn(
                                                        "h-4 w-4 shrink-0",
                                                        isSelected ? "text-primary" : "text-subtle-foreground"
                                                    )}
                                                    aria-hidden="true"
                                                />
                                                <div className="min-w-0">
                                                    <div className="truncate text-[13px] font-medium text-foreground">
                                                        {item.label}
                                                    </div>
                                                    {item.subtitle && (
                                                        <div className="truncate font-mono text-[11px] text-subtle-foreground">
                                                            {item.subtitle}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>

                                            {item.badge && (
                                                <span
                                                    className={cn(
                                                        "inline-flex shrink-0 items-center gap-1.5 rounded-sm border border-border bg-surface-sunken px-1.5 py-0.5 text-[10px] font-medium capitalize",
                                                        item.tone === "running"
                                                            ? "text-status-running"
                                                            : item.tone === "stopped"
                                                              ? "text-status-stopped"
                                                              : "text-muted-foreground"
                                                    )}
                                                >
                                                    <span
                                                        className={cn(
                                                            "h-1.5 w-1.5 rounded-full",
                                                            item.tone === "running"
                                                                ? "bg-status-running"
                                                                : item.tone === "stopped"
                                                                  ? "bg-status-stopped"
                                                                  : "bg-status-pending"
                                                        )}
                                                    />
                                                    {item.badge}
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        ))
                    )}
                </div>

                {/* Footer hints */}
                <div className="flex items-center justify-between border-t border-border bg-surface-sunken px-3.5 py-2 text-[11px] text-subtle-foreground">
                    <div className="flex items-center gap-3">
                        <span>
                            <kbd className="rounded-sm border border-border bg-surface px-1 py-0.5 font-mono text-[10px]">
                                ↑↓
                            </kbd>{" "}
                            Navigate
                        </span>
                        <span>
                            <kbd className="rounded-sm border border-border bg-surface px-1 py-0.5 font-mono text-[10px]">
                                ↵
                            </kbd>{" "}
                            Select
                        </span>
                    </div>
                    <span>
                        <kbd className="rounded-sm border border-border bg-surface px-1 py-0.5 font-mono text-[10px]">
                            ⌘K
                        </kbd>{" "}
                        /{" "}
                        <kbd className="rounded-sm border border-border bg-surface px-1 py-0.5 font-mono text-[10px]">
                            ⌘J
                        </kbd>
                    </span>
                </div>
            </div>
        </div>
    );
}
