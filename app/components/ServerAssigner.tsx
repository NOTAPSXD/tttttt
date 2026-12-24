"use client";

import { useState, useMemo } from "react";
import axios from "axios";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
    Search, Server, Globe, Check, Loader2, UserPlus,
    X, Filter, ChevronRight, Calendar, Activity,
    Mail, Copy
} from "lucide-react";
import { toast } from "sonner";
import RenewalDateModal from "./RenewalDateModal";
import { StatusBadge, Badge } from "@/app/components/ui/badge";
import { Button } from "@/app/components/ui/button";
import { EmptyState } from "@/app/components/ui/primitives";

// --- Types ---
interface ServerProps {
    id: string;
    name: string;
    // legacy id field removed from UI
    assignedTo?: {
        id: string;
        name: string;
        email: string;
    } | null;
    network?: {
        primary?: {
            ipv4?: { address: string }[];
        };
    };
    localId?: string;
    state?: {
        running?: boolean;
    };
    cpu?: string;
    memory?: string;
    renewalDate?: string | null;
}

interface UserProps {
    id: string;
    name: string;
    email: string;
    role: string;
}

export default function ServerAssigner({
    servers: initialServers,
    users,
    providerType = 'provider_a',
}: {
    servers: ServerProps[];
    users: UserProps[];
    providerType?: 'provider_a' | 'provider_b' | 'provider_c' | 'manual';
}) {
    const [servers, setServers] = useState(initialServers);
    const [viewMode, setViewMode] = useState<'UNASSIGNED' | 'ASSIGNED'>('UNASSIGNED');
    const [searchTerm, setSearchTerm] = useState("");

    // Modal State
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedServer, setSelectedServer] = useState<ServerProps | null>(null);
    const [selectedUserId, setSelectedUserId] = useState("");
    const [userSearch, setUserSearch] = useState("");
    const [notifyUser, setNotifyUser] = useState(true);
    const [loading, setLoading] = useState(false);
    const [copiedIp, setCopiedIp] = useState<string | null>(null);

    // Renewal Date Modal State
    const [isRenewalModalOpen, setIsRenewalModalOpen] = useState(false);
    const [renewalServer, setRenewalServer] = useState<ServerProps | null>(null);

    const router = useRouter();

    // --- Filtering Logic ---
    const filteredServers = useMemo(() => {
        return servers.filter(s => {
            const matchesSearch =
                s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                s.id.toString().includes(searchTerm) ||
                s.network?.primary?.ipv4?.[0]?.address?.includes(searchTerm) ||
                (s.assignedTo?.email || "").toLowerCase().includes(searchTerm);

            if (viewMode === 'UNASSIGNED') return !s.assignedTo && matchesSearch;
            if (viewMode === 'ASSIGNED') return s.assignedTo && matchesSearch;
            return false;
        });
    }, [servers, viewMode, searchTerm]);

    // Filter users inside the assign modal
    const filteredUsers = useMemo(() => {
        const q = userSearch.trim().toLowerCase();
        if (!q) return users;
        return users.filter(u =>
            (u.name || "").toLowerCase().includes(q) ||
            (u.email || "").toLowerCase().includes(q) ||
            (u.role || "").toLowerCase().includes(q)
        );
    }, [users, userSearch]);

    const selectedUser = useMemo(() => {
        return users.find(u => u.id === selectedUserId) || null;
    }, [users, selectedUserId]);

    // --- Actions ---
    const openAssignModal = (server: ServerProps) => {
        setSelectedServer(server);
        setSelectedUserId("");
        setUserSearch("");
        setNotifyUser(true);
        setIsModalOpen(true);
    };

    const closeAssignModal = () => {
        setIsModalOpen(false);
        setSelectedServer(null);
        setSelectedUserId("");
        setUserSearch("");
    };

    const copyToClipboard = (text: string, label: string) => {
        navigator.clipboard.writeText(text);
        setCopiedIp(text);
        toast.success(`Copied ${label} to clipboard`);
        setTimeout(() => setCopiedIp(null), 2000);
    };

    const handleAssign = async () => {
        if (!selectedUserId || !selectedServer) {
            toast.error("Please select a client to assign");
            return;
        }
        setLoading(true);
        try {
            const res = await axios.post("/api/admin/assign", {
                
                providerServerId: selectedServer.id,
                providerType,
                userId: selectedUserId,
                expectedOwnerId: selectedServer.assignedTo?.id || null,
                notify: notifyUser
            });

            // Optimistic Update
            const user = users.find(u => u.id === selectedUserId);
            setServers(prev => prev.map(s => {
                if (s.id === selectedServer.id) {
                    return {
                        ...s,
                        assignedTo: user ? { id: user.id, name: user.name, email: user.email } : null,
                        localId: res.data.server?.id || res.data.id || s.localId
                    };
                }
                return s;
            }));

            toast.success(`Server "${selectedServer.name}" assigned to ${user?.name || user?.email}`);
            closeAssignModal();
            router.refresh();
        } catch (e: any) {
            const msg = e.response?.data?.error || e.response?.data?.message || (typeof e.response?.data === 'string' ? e.response.data : e.message);
            toast.error(`Assignment Failed: ${msg}`);
        } finally {
            setLoading(false);
        }
    };

    const handleUnassign = async (server: ServerProps) => {
        if (!confirm(`Revoke access for ${server.assignedTo?.email}?`)) return;
        setLoading(true);
        try {
            const targetId = server.localId || server.id;
            await axios.post(`/api/admin/server/${targetId}/unassign`);

            setServers(prev => prev.map(s => {
                if (s.id === server.id) {
                    return { ...s, assignedTo: null, localId: undefined };
                }
                return s;
            }));
            toast.success(`Server unassigned successfully`);
            router.refresh();
        } catch (e: any) {
            const msg = e.response?.data?.error || e.response?.data?.message || (typeof e.response?.data === 'string' ? e.response.data : e.message);
            toast.error(`Unassign Failed: ${msg}`);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="space-y-5">
            {/* Toolbar */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 bg-surface border border-border p-3.5 rounded-md">
                <div className="flex gap-1 p-1 bg-surface-sunken rounded-sm border border-border">
                    <button
                        type="button"
                        onClick={() => setViewMode('UNASSIGNED')}
                        className={`px-3.5 py-1.5 rounded-sm text-xs font-medium transition-colors flex items-center gap-2 ${viewMode === 'UNASSIGNED'
                            ? 'bg-surface text-foreground border border-border-strong'
                            : 'text-muted-foreground hover:text-foreground border border-transparent'
                            }`}
                    >
                        Unassigned
                        <span className="bg-surface-sunken px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums text-muted-foreground border border-border">
                            {servers.filter(s => !s.assignedTo).length}
                        </span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setViewMode('ASSIGNED')}
                        className={`px-3.5 py-1.5 rounded-sm text-xs font-medium transition-colors flex items-center gap-2 ${viewMode === 'ASSIGNED'
                            ? 'bg-surface text-foreground border border-border-strong'
                            : 'text-muted-foreground hover:text-foreground border border-transparent'
                            }`}
                    >
                        Assigned
                        <span className="bg-surface-sunken px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums text-muted-foreground border border-border">
                            {servers.filter(s => s.assignedTo).length}
                        </span>
                    </button>
                </div>

                <div className="relative w-full md:w-80 group">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-subtle-foreground group-focus-within:text-primary transition-colors" />
                    <input
                        type="text"
                        placeholder="Search by name, IP, or user..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full h-9 bg-surface-sunken border border-border rounded-sm pl-9 pr-3 text-xs text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-colors placeholder:text-subtle-foreground"
                    />
                </div>
            </div>

            {/* List Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
                {filteredServers.map((server) => {
                    const primaryIp = server.network?.primary?.ipv4?.[0]?.address;
                    return (
                        <div key={server.id} className="bg-surface border border-border rounded-md overflow-hidden hover:border-border-strong transition-colors group flex flex-col">

                            {/* Card Header */}
                            <div className="p-4 flex-1">
                                <div className="flex justify-between items-start gap-2 mb-3.5">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <div className={`w-9 h-9 rounded-sm flex items-center justify-center shrink-0 border ${server.assignedTo
                                            ? "bg-primary-soft border-primary/20 text-primary"
                                            : "bg-surface-sunken border-border text-muted-foreground"
                                            }`}>
                                            <Server className="w-4 h-4" />
                                        </div>
                                        <div className="min-w-0">
                                            <h3 className="font-semibold text-foreground text-sm truncate">{server.name}</h3>
                                            <button
                                                type="button"
                                                onClick={() => copyToClipboard(server.id, "Server ID")}
                                                className="text-[11px] text-subtle-foreground hover:text-foreground font-mono flex items-center gap-1 transition-colors text-left"
                                                title="Click to copy server ID"
                                            >
                                                <span>ID: {server.id.length > 16 ? `${server.id.substring(0, 14)}...` : server.id}</span>
                                                <Copy className="w-2.5 h-2.5 opacity-60" />
                                            </button>
                                        </div>
                                    </div>
                                    <StatusBadge
                                        label={server.state?.running ? "Running" : "Offline"}
                                        tone={server.state?.running ? "running" : "stopped"}
                                        pulse={Boolean(server.state?.running)}
                                    />
                                </div>

                                {/* Specs / IP */}
                                <div className="grid grid-cols-2 gap-2 mb-3.5">
                                    <button
                                        type="button"
                                        disabled={!primaryIp}
                                        onClick={() => primaryIp && copyToClipboard(primaryIp, "IP Address")}
                                        className="bg-surface-sunken hover:bg-surface-hover border border-border rounded-sm px-2.5 py-1.5 flex items-center justify-between text-left transition-colors group/ip disabled:opacity-60"
                                    >
                                        <div className="flex items-center gap-1.5 min-w-0">
                                            <Globe className="w-3 h-3 text-subtle-foreground shrink-0" />
                                            <span className="text-xs text-foreground font-mono truncate">
                                                {primaryIp || "No IP"}
                                            </span>
                                        </div>
                                        {primaryIp && (
                                            <Copy className="w-3 h-3 text-subtle-foreground group-hover/ip:text-foreground opacity-0 group-hover/ip:opacity-100 transition-opacity shrink-0 ml-1" />
                                        )}
                                    </button>
                                    <div className="bg-surface-sunken border border-border rounded-sm px-2.5 py-1.5 flex items-center gap-2">
                                        <span className="text-[10px] uppercase font-medium text-subtle-foreground">CPU</span>
                                        <span className="text-xs text-foreground font-mono truncate tabular-nums">
                                            {server.cpu || "N/A"}
                                        </span>
                                    </div>
                                </div>

                                {/* Assignment Status */}
                                {server.assignedTo ? (
                                    <>
                                        <div className="mt-2 pt-3 border-t border-border flex items-center justify-between gap-2.5">
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <div className="w-8 h-8 rounded-sm bg-primary-soft border border-primary/20 flex items-center justify-center text-primary text-xs font-semibold shrink-0">
                                                    {(server.assignedTo.name?.[0] || server.assignedTo.email?.[0] || "U").toUpperCase()}
                                                </div>
                                                <div className="overflow-hidden min-w-0">
                                                    <p className="text-xs font-semibold text-foreground truncate">{server.assignedTo.name || "Client"}</p>
                                                    <p className="text-[11px] text-muted-foreground font-mono truncate">{server.assignedTo.email}</p>
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setRenewalServer(server);
                                                    setIsRenewalModalOpen(true);
                                                }}
                                                className="p-1.5 rounded-sm border border-border hover:border-border-strong bg-surface-sunken text-muted-foreground hover:text-foreground transition-colors shrink-0"
                                                title="Set / Edit Renewal Date"
                                            >
                                                <Calendar className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                        {/* Renewal Date Badge */}
                                        {server.renewalDate && (() => {
                                            const today = new Date();
                                            const renewal = new Date(server.renewalDate);
                                            const diffTime = renewal.getTime() - today.getTime();
                                            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

                                            return (
                                                <div
                                                    onClick={() => {
                                                        setRenewalServer(server);
                                                        setIsRenewalModalOpen(true);
                                                    }}
                                                    className={`mt-2.5 px-2.5 py-1.5 rounded-sm border text-xs font-medium flex items-center justify-between cursor-pointer transition-colors tabular-nums ${diffDays < 0
                                                        ? 'bg-status-stopped-bg border-status-stopped/25 text-status-stopped'
                                                        : diffDays <= 7
                                                            ? 'bg-status-pending-bg border-status-pending/25 text-status-pending'
                                                            : 'bg-status-running-bg border-status-running/25 text-status-running'
                                                        }`}
                                                >
                                                    <div className="flex items-center gap-1.5">
                                                        <Calendar className="w-3 h-3" />
                                                        <span>
                                                            {diffDays < 0
                                                                ? `Expired ${Math.abs(diffDays)}d ago`
                                                                : diffDays === 0
                                                                    ? 'Expires today'
                                                                    : `${diffDays}d until renewal`
                                                            }
                                                        </span>
                                                    </div>
                                                    <span className="text-[10px] opacity-80 underline">Edit</span>
                                                </div>
                                            );
                                        })()}
                                    </>
                                ) : (
                                    <div className="mt-2 pt-3 border-t border-border flex items-center gap-2.5 text-muted-foreground">
                                        <div className="w-8 h-8 rounded-sm border border-dashed border-border-strong bg-surface-sunken flex items-center justify-center shrink-0">
                                            <UserPlus className="w-3.5 h-3.5 text-muted-foreground" />
                                        </div>
                                        <div>
                                            <p className="text-xs font-medium text-foreground">Available Server</p>
                                            <p className="text-[11px] text-subtle-foreground">Unassigned • Ready to link</p>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Actions Footer */}
                            <div className="bg-surface-sunken border-t border-border p-3">
                                {server.assignedTo ? (
                                    <div className="flex gap-2">
                                        <Link
                                            href={`/admin/vps/${server.localId || server.id}`}
                                            className="flex-1 h-8 rounded-sm bg-surface hover:bg-surface-hover border border-border-strong text-foreground text-xs font-medium transition-colors flex items-center justify-center gap-1.5"
                                        >
                                            <Activity className="w-3.5 h-3.5" />
                                            Manage
                                        </Link>
                                        <Button
                                            type="button"
                                            variant="danger"
                                            size="sm"
                                            onClick={() => handleUnassign(server)}
                                            disabled={loading}
                                            className="flex-1 h-8"
                                        >
                                            Unassign
                                        </Button>
                                    </div>
                                ) : (
                                    <div className="flex gap-2">
                                        <Link
                                            href={`/admin/vps/${server.localId || server.id}`}
                                            className="flex-1 h-8 rounded-sm bg-surface hover:bg-surface-hover border border-border-strong text-foreground text-xs font-medium transition-colors flex items-center justify-center gap-1.5"
                                        >
                                            <Activity className="w-3.5 h-3.5" />
                                            Manage
                                        </Link>
                                        <Button
                                            type="button"
                                            variant="primary"
                                            size="sm"
                                            onClick={() => openAssignModal(server)}
                                            className="flex-[2] h-8"
                                        >
                                            Assign Client <ChevronRight className="w-3.5 h-3.5" />
                                        </Button>
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Empty State */}
            {filteredServers.length === 0 && (
                <EmptyState
                    icon={<Filter className="w-5 h-5" />}
                    title="No servers match your criteria"
                    description="Try adjusting your view filter or search terms."
                />
            )}

            {/* Assign Modal */}
            {isModalOpen && selectedServer && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-[2px] z-50 flex items-center justify-center p-4">
                    <div className="bg-surface-elevated w-full max-w-lg rounded-lg border border-border-strong shadow-lg overflow-hidden flex flex-col max-h-[90vh]">
                        {/* Modal Header */}
                        <div className="px-5 py-4 border-b border-border flex justify-between items-start">
                            <div>
                                <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                                    <UserPlus className="w-4 h-4 text-primary" />
                                    Assign Server to Client
                                </h3>
                                <p className="text-xs text-muted-foreground mt-1">
                                    <span className="font-medium text-foreground">{selectedServer.name}</span>
                                    <span className="mx-1.5 text-subtle-foreground">•</span>
                                    <span className="font-mono text-subtle-foreground">{selectedServer.id}</span>
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={closeAssignModal}
                                className="p-1 rounded-sm text-muted-foreground hover:text-foreground hover:bg-surface-hover transition-colors"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div className="p-5 space-y-4 overflow-y-auto flex-1">
                            {/* Selected Client Preview Card */}
                            {selectedUser ? (
                                <div className="p-3.5 rounded-md border border-primary/30 bg-primary-soft flex items-center justify-between">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="w-9 h-9 rounded-full bg-primary/15 border border-primary/30 flex items-center justify-center text-primary font-semibold text-xs shrink-0">
                                            {(selectedUser.name?.[0] || selectedUser.email?.[0] || "U").toUpperCase()}
                                        </div>
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2">
                                                <p className="text-sm font-semibold text-foreground truncate">{selectedUser.name || "User"}</p>
                                                <Badge variant="primary" className="font-mono uppercase">{selectedUser.role}</Badge>
                                            </div>
                                            <p className="text-xs text-muted-foreground font-mono truncate">{selectedUser.email}</p>
                                        </div>
                                    </div>
                                    <Button
                                        type="button"
                                        variant="secondary"
                                        size="sm"
                                        onClick={() => setSelectedUserId("")}
                                    >
                                        Change
                                    </Button>
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <label className="text-xs font-medium text-muted-foreground">
                                            Select Client Account
                                        </label>
                                        <span className="text-[11px] text-subtle-foreground font-medium tabular-nums">
                                            {filteredUsers.length} available
                                        </span>
                                    </div>

                                    {/* Client Search Bar */}
                                    <div className="relative">
                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-subtle-foreground" />
                                        <input
                                            type="text"
                                            value={userSearch}
                                            onChange={(e) => setUserSearch(e.target.value)}
                                            placeholder="Search by name, email, or role..."
                                            autoFocus
                                            className="w-full h-9 bg-surface-sunken border border-border rounded-sm pl-9 pr-8 text-xs text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 placeholder:text-subtle-foreground transition-colors"
                                        />
                                        {userSearch && (
                                            <button
                                                type="button"
                                                onClick={() => setUserSearch("")}
                                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5"
                                            >
                                                <X className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </div>

                                    {/* User Scroll List */}
                                    <div className="max-h-56 overflow-y-auto space-y-1 border border-border rounded-sm p-1.5 bg-surface-sunken">
                                        {filteredUsers.length === 0 ? (
                                            <div className="p-6 text-center text-xs text-muted-foreground">
                                                No users found matching &quot;{userSearch}&quot;
                                            </div>
                                        ) : (
                                            filteredUsers.map((u) => {
                                                const isSelected = selectedUserId === u.id;
                                                const roleVariant =
                                                    u.role?.toUpperCase() === "ADMIN" || u.role?.toUpperCase() === "SUPER_ADMIN"
                                                        ? "primary"
                                                        : u.role?.toUpperCase() === "SUPPORT"
                                                            ? "pending"
                                                            : "default";

                                                return (
                                                    <div
                                                        key={u.id}
                                                        onClick={() => setSelectedUserId(u.id)}
                                                        className={`p-2.5 rounded-sm cursor-pointer flex items-center justify-between transition-colors ${isSelected
                                                            ? "bg-primary-soft border border-primary/30 text-foreground"
                                                            : "hover:bg-surface-hover border border-transparent text-foreground"
                                                            }`}
                                                    >
                                                        <div className="flex items-center gap-2.5 min-w-0">
                                                            <div className="w-7 h-7 rounded-full bg-surface border border-border flex items-center justify-center text-muted-foreground text-xs font-semibold shrink-0">
                                                                {(u.name?.[0] || u.email?.[0] || "U").toUpperCase()}
                                                            </div>
                                                            <div className="min-w-0 text-left">
                                                                <p className="text-xs font-semibold text-foreground truncate">
                                                                    {u.name || "Unnamed User"}
                                                                </p>
                                                                <p className="text-[11px] text-muted-foreground font-mono truncate">
                                                                    {u.email}
                                                                </p>
                                                            </div>
                                                        </div>
                                                        <div className="flex items-center gap-2 shrink-0">
                                                            <Badge variant={roleVariant} className="font-mono uppercase">{u.role}</Badge>
                                                            {isSelected && <Check className="w-4 h-4 text-primary" />}
                                                        </div>
                                                    </div>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* Email Notification Option */}
                            <div
                                onClick={() => setNotifyUser(!notifyUser)}
                                className={`flex items-start gap-3 p-3.5 rounded-md border cursor-pointer transition-colors ${notifyUser
                                    ? "bg-primary-soft border-primary/30"
                                    : "bg-surface-sunken border-border"
                                    }`}
                            >
                                <div className={`w-4 h-4 mt-0.5 rounded-sm border flex items-center justify-center transition-colors ${notifyUser ? "bg-primary border-primary text-primary-foreground" : "border-border-strong bg-surface"
                                    }`}>
                                    {notifyUser && <Check className="w-3 h-3" />}
                                </div>
                                <div>
                                    <p className={`text-xs font-semibold flex items-center gap-1.5 ${notifyUser ? "text-foreground" : "text-muted-foreground"}`}>
                                        <Mail className="w-3.5 h-3.5 text-primary" />
                                        Send Email Notification
                                    </p>
                                    <p className="text-[11px] text-muted-foreground mt-0.5">
                                        Client will receive a branded CrateHost.in onboarding email with dashboard link.
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Modal Footer */}
                        <div className="px-5 py-3.5 border-t border-border bg-surface-sunken flex justify-end gap-2">
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={closeAssignModal}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                onClick={handleAssign}
                                disabled={!selectedUserId || loading}
                            >
                                {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                Confirm Assignment
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {/* Renewal Date Modal */}
            {isRenewalModalOpen && renewalServer && (
                <RenewalDateModal
                    serverId={renewalServer.localId || renewalServer.id}
                    serverName={renewalServer.name}
                    currentRenewalDate={renewalServer.renewalDate}
                    onClose={() => {
                        setIsRenewalModalOpen(false);
                        setRenewalServer(null);
                    }}
                    onUpdate={(newDate) => {
                        setServers(prev => prev.map(s =>
                            s.id === renewalServer.id
                                ? { ...s, renewalDate: newDate }
                                : s
                        ));
                        router.refresh();
                    }}
                />
            )}
        </div>
    );
}
