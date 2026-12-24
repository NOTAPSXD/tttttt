"use client";

import { useState, useMemo } from "react";
import axios from "axios";
import { useRouter } from "next/navigation";
import {
    Loader2, Plus, Trash2, Key, X, Shield,
    Search, Edit2, Copy, Clock,
    Users, Server, Check,
    ShieldCheck, ShieldAlert, Download, LayoutGrid, List
} from "lucide-react";
import { Badge } from "@/app/components/ui/badge";
import { Button } from "@/app/components/ui/button";
import { EmptyState } from "@/app/components/ui/primitives";

// --- Types ---
export type UserRoleType = "CLIENT" | "SUPPORT" | "ADMIN" | "SUPER_ADMIN";

export interface UserQuotas {
    maxVms?: number | null;
    maxVcpu?: number | null;
    maxRamGb?: number | null;
    maxDiskGb?: number | null;
    maxSnapshots?: number | null;
}

export interface UserData {
    id: string;
    _id?: string;
    name: string;
    email: string;
    role: UserRoleType;
    status?: "active" | "suspended";
    suspended?: boolean;
    verified?: boolean;
    balance?: number;
    discordId?: string | null;
    lastLogin?: string | null;
    lastLoginIp?: string | null;
    createdAt?: string | null;
    twoFactorEnabled?: boolean;
    serversCount?: number;
    _count?: { servers: number };
    quotas?: UserQuotas | null;
}

interface UserActivity {
    id: string;
    userId: string;
    action: string;
    timestamp: string;
    ipAddress?: string;
    userAgent?: string;
    details?: string;
}

export default function UserManagement({ users: initialUsers }: { users: UserData[] }) {
    const router = useRouter();

    // --- State ---
    const [users, setUsers] = useState<UserData[]>(initialUsers);
    const [searchTerm, setSearchTerm] = useState("");
    const [roleFilter, setRoleFilter] = useState<"ALL" | UserRoleType>("ALL");
    const [twoFactorFilter, setTwoFactorFilter] = useState<"ALL" | "ENABLED" | "DISABLED">("ALL");
    const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
    const [viewMode, setViewMode] = useState<"table" | "grid">("table");
    const [activeMenu, setActiveMenu] = useState<string | null>(null);
    const [copiedEmail, setCopiedEmail] = useState<string | null>(null);
    const [feedback, setFeedback] = useState<{ message: string; type: "success" | "error" } | null>(null);

    // --- Modals ---
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [editingUser, setEditingUser] = useState<UserData | null>(null);
    const [resetUser, setResetUser] = useState<UserData | null>(null);
    const [deleteUser, setDeleteUser] = useState<UserData | null>(null);
    const [activityUser, setActivityUser] = useState<UserData | null>(null);

    // --- Form States ---
    const [formName, setFormName] = useState("");
    const [formEmail, setFormEmail] = useState("");
    const [formPassword, setFormPassword] = useState("");
    const [formRole, setFormRole] = useState<UserRoleType>("CLIENT");
    const [formMaxVms, setFormMaxVms] = useState("");
    const [formMaxVcpu, setFormMaxVcpu] = useState("");
    const [formMaxRamGb, setFormMaxRamGb] = useState("");
    const [formMaxDiskGb, setFormMaxDiskGb] = useState("");
    const [formMaxSnapshots, setFormMaxSnapshots] = useState("");
    const [formBusy, setFormBusy] = useState(false);

    // --- Password Reset State ---
    const [resetPass, setResetPass] = useState("");
    const [resetBusy, setResetBusy] = useState(false);

    // --- Activity State ---
    const [userActivities, setUserActivities] = useState<UserActivity[]>([]);
    const [loadingActivities, setLoadingActivities] = useState(false);

    // --- Delete State ---
    const [deleteBusy, setDeleteBusy] = useState(false);

    const showToast = (message: string, type: "success" | "error" = "success") => {
        setFeedback({ message, type });
        setTimeout(() => setFeedback(null), 4000);
    };

    // --- Filtering ---
    const filteredUsers = useMemo(() => {
        return users.filter((user) => {
            const term = searchTerm.toLowerCase().trim();
            const matchesSearch =
                !term ||
                user.name.toLowerCase().includes(term) ||
                user.email.toLowerCase().includes(term) ||
                user.id.toLowerCase().includes(term) ||
                (user.lastLoginIp && user.lastLoginIp.toLowerCase().includes(term));

            const matchesRole = roleFilter === "ALL" || user.role === roleFilter;

            const matches2FA =
                twoFactorFilter === "ALL" ||
                (twoFactorFilter === "ENABLED" && user.twoFactorEnabled) ||
                (twoFactorFilter === "DISABLED" && !user.twoFactorEnabled);

            return matchesSearch && matchesRole && matches2FA;
        });
    }, [users, searchTerm, roleFilter, twoFactorFilter]);

    // --- Stats ---
    const stats = useMemo(() => {
        const total = users.length;
        const clients = users.filter((u) => u.role === "CLIENT").length;
        const staff = users.filter((u) => u.role === "ADMIN" || u.role === "SUPER_ADMIN" || u.role === "SUPPORT").length;
        const servers = users.reduce((acc, u) => acc + (u.serversCount || u._count?.servers || 0), 0);
        return { total, clients, staff, servers };
    }, [users]);

    // --- Helpers ---
    const copyToClipboard = (text: string, label = "Email") => {
        navigator.clipboard.writeText(text);
        setCopiedEmail(text);
        showToast(`${label} copied to clipboard!`, "success");
        setTimeout(() => setCopiedEmail(null), 2500);
    };

    const generateRandomPassword = () => {
        const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%^&*";
        let pwd = "";
        for (let i = 0; i < 16; i++) {
            pwd += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        return pwd;
    };

    const toggleSelectUser = (id: string) => {
        setSelectedUsers((prev) =>
            prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
        );
    };

    const selectAll = () => {
        if (selectedUsers.length === filteredUsers.length) {
            setSelectedUsers([]);
        } else {
            setSelectedUsers(filteredUsers.map((u) => u.id));
        }
    };

    const exportCsv = () => {
        const targets = selectedUsers.length > 0
            ? users.filter((u) => selectedUsers.includes(u.id))
            : filteredUsers;

        if (targets.length === 0) return;

        const headers = ["User ID", "Name", "Email", "Role", "Status", "Servers", "2FA Enabled", "Last Login", "Created At"];
        const rows = targets.map((u) => [
            `"${u.id}"`,
            `"${u.name.replace(/"/g, '""')}"`,
            `"${u.email}"`,
            `"${u.role}"`,
            `"${u.status || 'active'}"`,
            u.serversCount || u._count?.servers || 0,
            u.twoFactorEnabled ? "Yes" : "No",
            `"${u.lastLogin ? new Date(u.lastLogin).toISOString() : 'Never'}"`,
            `"${u.createdAt ? new Date(u.createdAt).toISOString() : 'Unknown'}"`,
        ]);

        const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.setAttribute("download", `cratehost-users-${new Date().toISOString().slice(0, 10)}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        showToast(`Exported ${targets.length} users to CSV.`, "success");
    };

    const copySelectedEmails = () => {
        const targets = users.filter((u) => selectedUsers.includes(u.id));
        const emails = targets.map((u) => u.email).join(", ");
        copyToClipboard(emails, `${targets.length} emails`);
    };

    // --- Action Handlers ---
    const handleOpenAdd = () => {
        setEditingUser(null);
        setFormName("");
        setFormEmail("");
        setFormPassword("");
        setFormRole("CLIENT");
        setFormMaxVms("");
        setFormMaxVcpu("");
        setFormMaxRamGb("");
        setFormMaxDiskGb("");
        setFormMaxSnapshots("");
        setIsFormOpen(true);
    };

    const handleOpenEdit = (user: UserData) => {
        setEditingUser(user);
        setFormName(user.name);
        setFormEmail(user.email);
        setFormPassword("");
        setFormRole(user.role);
        setFormMaxVms(user.quotas?.maxVms != null ? String(user.quotas.maxVms) : "");
        setFormMaxVcpu(user.quotas?.maxVcpu != null ? String(user.quotas.maxVcpu) : "");
        setFormMaxRamGb(user.quotas?.maxRamGb != null ? String(user.quotas.maxRamGb) : "");
        setFormMaxDiskGb(user.quotas?.maxDiskGb != null ? String(user.quotas.maxDiskGb) : "");
        setFormMaxSnapshots(user.quotas?.maxSnapshots != null ? String(user.quotas.maxSnapshots) : "");
        setIsFormOpen(true);
        setActiveMenu(null);
    };

    const parseQuotaInput = (val: string): number | null => {
        const trimmed = val.trim();
        if (!trimmed) return null;
        const parsed = Number(trimmed);
        return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : null;
    };

    const formatQuotaSummary = (quotas?: UserQuotas | null): string => {
        if (!quotas) return "Unlimited";
        const parts: string[] = [];
        if (quotas.maxVms != null) parts.push(`${quotas.maxVms} VMs`);
        if (quotas.maxVcpu != null) parts.push(`${quotas.maxVcpu} vCPU`);
        if (quotas.maxRamGb != null) parts.push(`${quotas.maxRamGb} GB RAM`);
        if (quotas.maxDiskGb != null) parts.push(`${quotas.maxDiskGb} GB Disk`);
        if (quotas.maxSnapshots != null) parts.push(`${quotas.maxSnapshots} Snaps`);
        return parts.length > 0 ? parts.join(" · ") : "Unlimited";
    };

    const handleSubmitUser = async (e: React.FormEvent) => {
        e.preventDefault();
        setFormBusy(true);
        try {
            if (editingUser) {
                const quotasPayload: UserQuotas = {
                    maxVms: parseQuotaInput(formMaxVms),
                    maxVcpu: parseQuotaInput(formMaxVcpu),
                    maxRamGb: parseQuotaInput(formMaxRamGb),
                    maxDiskGb: parseQuotaInput(formMaxDiskGb),
                    maxSnapshots: parseQuotaInput(formMaxSnapshots),
                };
                const res = await axios.put(`/api/admin/users/${editingUser.id}`, {
                    name: formName,
                    email: formEmail,
                    role: formRole,
                    quotas: quotasPayload,
                });
                const savedQuotas = res.data?.user?.quotas ?? quotasPayload;
                setUsers((prev) =>
                    prev.map((u) =>
                        u.id === editingUser.id
                            ? { ...u, name: formName, email: formEmail, role: formRole, quotas: savedQuotas }
                            : u
                    )
                );
                showToast("User details and quotas updated successfully.", "success");
            } else {
                const res = await axios.post("/api/admin/users", {
                    name: formName,
                    email: formEmail,
                    password: formPassword || undefined,
                    role: formRole,
                });
                const created = res.data?.user || res.data;
                const newUser: UserData = {
                    id: created.id || created._id,
                    name: formName,
                    email: formEmail,
                    role: formRole,
                    status: "active",
                    serversCount: 0,
                    _count: { servers: 0 },
                    createdAt: new Date().toISOString(),
                };
                setUsers((prev) => [newUser, ...prev]);
                showToast(created.emailed ? "Account created. Email accepted by SMTP." : "Account created. Email failed. Retry from Overview.", created.emailed ? "success" : "error");
            }
            setIsFormOpen(false);
            router.refresh();
        } catch (error: any) {
            showToast(error.response?.data?.error || "Operation failed", "error");
        } finally {
            setFormBusy(false);
        }
    };

    const handleOpenReset = (user: UserData) => {
        setResetUser(user);
        setResetPass(generateRandomPassword());
        setActiveMenu(null);
    };

    const handleResetPassword = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!resetUser) return;
        setResetBusy(true);
        try {
            await axios.post(`/api/admin/users/${resetUser.id}/password`, { password: resetPass });
            showToast(`Password updated for ${resetUser.name}. Sessions invalidated.`, "success");
            setResetUser(null);
        } catch (error: any) {
            showToast(error.response?.data?.error || "Failed to reset password", "error");
        } finally {
            setResetBusy(false);
        }
    };

    const handleOpenActivity = async (user: UserData) => {
        setActivityUser(user);
        setLoadingActivities(true);
        setActiveMenu(null);
        try {
            const res = await axios.get(`/api/admin/users/${user.id}/activity`);
            setUserActivities(res.data?.activities || []);
        } catch {
            setUserActivities([]);
        } finally {
            setLoadingActivities(false);
        }
    };

    const handleDelete = async () => {
        if (!deleteUser) return;
        setDeleteBusy(true);
        try {
            await axios.delete(`/api/admin/users/${deleteUser.id}`);
            setUsers((prev) => prev.filter((u) => u.id !== deleteUser.id));
            setSelectedUsers((prev) => prev.filter((id) => id !== deleteUser.id));
            showToast(`User ${deleteUser.name} deleted successfully.`, "success");
            setDeleteUser(null);
            router.refresh();
        } catch (error: any) {
            showToast(error.response?.data?.error || "Failed to delete user", "error");
        } finally {
            setDeleteBusy(false);
        }
    };

    const formatRelativeTime = (iso?: string | null) => {
        if (!iso) return "Never";
        const date = new Date(iso);
        const diffMs = Date.now() - date.getTime();
        const diffMins = Math.floor(diffMs / 60000);
        if (diffMins < 2) return "Just now";
        if (diffMins < 60) return `${diffMins}m ago`;
        const diffHours = Math.floor(diffMins / 60);
        if (diffHours < 24) return `${diffHours}h ago`;
        const diffDays = Math.floor(diffHours / 24);
        if (diffDays < 30) return `${diffDays}d ago`;
        return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
    };

    const getRoleBadge = (role: UserRoleType) => {
        switch (role) {
            case "SUPER_ADMIN":
                return (
                    <Badge variant="pending" className="font-mono uppercase text-[10px]">
                        SUPER ADMIN
                    </Badge>
                );
            case "ADMIN":
                return (
                    <Badge variant="primary" className="font-mono uppercase text-[10px]">
                        ADMIN
                    </Badge>
                );
            case "SUPPORT":
                return (
                    <Badge variant="running" className="font-mono uppercase text-[10px]">
                        SUPPORT
                    </Badge>
                );
            default:
                return (
                    <Badge variant="default" className="font-mono uppercase text-[10px]">
                        CLIENT
                    </Badge>
                );
        }
    };

    return (
        <div className="space-y-6">
            {/* Toast Feedback */}
            {feedback && (
                <div
                    className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-md border text-xs font-medium flex items-center gap-2 shadow-lg ${
                        feedback.type === "success"
                            ? "bg-surface-elevated text-status-running border-status-running/30"
                            : "bg-surface-elevated text-status-stopped border-status-stopped/30"
                    }`}
                >
                    {feedback.type === "success" ? <Check className="w-4 h-4" /> : <ShieldAlert className="w-4 h-4" />}
                    <span>{feedback.message}</span>
                </div>
            )}

            {/* Page Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-semibold text-foreground tracking-tight">User Accounts</h1>
                    <p className="text-xs text-muted-foreground mt-1">
                        Manage user authentication, permissions, assigned VPS instances, and credentials.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Button
                        type="button"
                        variant="primary"
                        size="md"
                        onClick={handleOpenAdd}
                    >
                        <Plus className="w-3.5 h-3.5" /> Add User
                    </Button>
                </div>
            </div>

            {/* Stats Row */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-surface border border-border rounded-md p-4">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">Total Accounts</span>
                        <Users className="w-4 h-4 text-primary" />
                    </div>
                    <p className="text-2xl font-semibold text-foreground mt-2 font-mono tabular-nums">{stats.total}</p>
                </div>

                <div className="bg-surface border border-border rounded-md p-4">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">Clients</span>
                        <Users className="w-4 h-4 text-subtle-foreground" />
                    </div>
                    <p className="text-2xl font-semibold text-foreground mt-2 font-mono tabular-nums">{stats.clients}</p>
                </div>

                <div className="bg-surface border border-border rounded-md p-4">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">Staff &amp; Admins</span>
                        <Shield className="w-4 h-4 text-primary" />
                    </div>
                    <p className="text-2xl font-semibold text-foreground mt-2 font-mono tabular-nums">{stats.staff}</p>
                </div>

                <div className="bg-surface border border-border rounded-md p-4">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-muted-foreground">Assigned Servers</span>
                        <Server className="w-4 h-4 text-status-running" />
                    </div>
                    <p className="text-2xl font-semibold text-foreground mt-2 font-mono tabular-nums">{stats.servers}</p>
                </div>
            </div>

            {/* Filter & Search Toolbar */}
            <div className="bg-surface border border-border rounded-md p-3 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
                <div className="flex flex-1 flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    {/* Search */}
                    <div className="relative flex-1 min-w-[240px]">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-subtle-foreground" />
                        <input
                            type="text"
                            placeholder="Search by name, email, ID, or IP…"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full h-9 bg-surface-sunken border border-border rounded-sm pl-9 pr-8 text-xs text-foreground placeholder:text-subtle-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-colors"
                        />
                        {searchTerm && (
                            <button
                                type="button"
                                onClick={() => setSearchTerm("")}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>

                    {/* Role Filter */}
                    <div className="flex items-center gap-1.5">
                        <select
                            value={roleFilter}
                            onChange={(e) => setRoleFilter(e.target.value as any)}
                            className="h-9 bg-surface-sunken border border-border rounded-sm px-2.5 text-xs text-foreground focus:outline-none focus:border-primary"
                        >
                            <option value="ALL">All Roles</option>
                            <option value="CLIENT">Clients</option>
                            <option value="SUPPORT">Support</option>
                            <option value="ADMIN">Admins</option>
                            <option value="SUPER_ADMIN">Super Admins</option>
                        </select>

                        {/* 2FA Filter */}
                        <select
                            value={twoFactorFilter}
                            onChange={(e) => setTwoFactorFilter(e.target.value as any)}
                            className="h-9 bg-surface-sunken border border-border rounded-sm px-2.5 text-xs text-foreground focus:outline-none focus:border-primary"
                        >
                            <option value="ALL">All 2FA</option>
                            <option value="ENABLED">2FA Active</option>
                            <option value="DISABLED">2FA Inactive</option>
                        </select>
                    </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-2">
                    {/* View Switcher */}
                    <div className="flex items-center border border-border rounded-sm bg-surface-sunken p-0.5">
                        <button
                            type="button"
                            onClick={() => setViewMode("table")}
                            className={`p-1.5 rounded-sm text-xs transition-colors ${
                                viewMode === "table" ? "bg-surface text-foreground border border-border-strong" : "text-muted-foreground hover:text-foreground border border-transparent"
                            }`}
                            title="Table View"
                        >
                            <List className="w-3.5 h-3.5" />
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode("grid")}
                            className={`p-1.5 rounded-sm text-xs transition-colors ${
                                viewMode === "grid" ? "bg-surface text-foreground border border-border-strong" : "text-muted-foreground hover:text-foreground border border-transparent"
                            }`}
                            title="Grid View"
                        >
                            <LayoutGrid className="w-3.5 h-3.5" />
                        </button>
                    </div>

                    <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={exportCsv}
                        title="Export CSV"
                    >
                        <Download className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Export</span>
                    </Button>
                </div>
            </div>

            {/* Bulk Selection Bar */}
            {selectedUsers.length > 0 && (
                <div className="bg-primary-soft border border-primary/25 rounded-md px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-foreground">
                    <span className="font-medium font-mono tabular-nums">
                        {selectedUsers.length} user{selectedUsers.length === 1 ? "" : "s"} selected
                    </span>
                    <div className="flex items-center gap-2">
                        <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={copySelectedEmails}
                        >
                            Copy Emails
                        </Button>
                        <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={exportCsv}
                        >
                            Export Selected
                        </Button>
                        <button
                            type="button"
                            onClick={() => setSelectedUsers([])}
                            className="text-xs text-primary hover:underline underline-offset-2 ml-1"
                        >
                            Deselect all
                        </button>
                    </div>
                </div>
            )}

            {/* Content: Table or Grid */}
            {filteredUsers.length === 0 ? (
                <EmptyState
                    icon={<Users className="w-5 h-5" />}
                    title="No users found"
                    description="Try adjusting your search query or clear the role filters."
                />
            ) : viewMode === "table" ? (
                <div className="bg-surface border border-border rounded-md overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                        <thead>
                            <tr className="border-b border-border bg-surface-sunken text-[11px] font-medium uppercase tracking-wider text-subtle-foreground">
                                <th className="py-3 px-4 w-10">
                                    <input
                                        type="checkbox"
                                        checked={selectedUsers.length === filteredUsers.length && filteredUsers.length > 0}
                                        onChange={selectAll}
                                        className="rounded border-border-strong bg-surface-sunken text-primary focus:ring-0 focus:ring-offset-0 cursor-pointer"
                                    />
                                </th>
                                <th className="py-3 px-4">User</th>
                                <th className="py-3 px-4">Role</th>
                                <th className="py-3 px-4">Security</th>
                                <th className="py-3 px-4">Servers</th>
                                <th className="py-3 px-4">Quotas</th>
                                <th className="py-3 px-4">Last Login</th>
                                <th className="py-3 px-4">Joined</th>
                                <th className="py-3 px-4 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {filteredUsers.map((user) => {
                                const isSelected = selectedUsers.includes(user.id);
                                const initials = (user.name || user.email)
                                    .slice(0, 2)
                                    .toUpperCase();

                                return (
                                    <tr
                                        key={user.id}
                                        className={`h-12 group transition-colors ${
                                            isSelected ? "bg-primary-soft" : "hover:bg-surface-hover"
                                        }`}
                                    >
                                        <td className="py-2.5 px-4">
                                            <input
                                                type="checkbox"
                                                checked={isSelected}
                                                onChange={() => toggleSelectUser(user.id)}
                                                className="rounded border-border-strong bg-surface-sunken text-primary focus:ring-0 focus:ring-offset-0 cursor-pointer"
                                            />
                                        </td>
                                        <td className="py-2.5 px-4">
                                            <div className="flex items-center gap-3">
                                                <div className="w-8 h-8 rounded-sm bg-surface-sunken border border-border flex items-center justify-center font-mono text-[11px] font-semibold text-foreground shrink-0">
                                                    {initials}
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="font-medium text-foreground truncate">
                                                        {user.name}
                                                    </div>
                                                    <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                                                        <span className="truncate">{user.email}</span>
                                                        <button
                                                            type="button"
                                                            onClick={() => copyToClipboard(user.email)}
                                                            className="text-subtle-foreground hover:text-foreground transition-colors"
                                                            title="Copy email"
                                                        >
                                                            {copiedEmail === user.email ? (
                                                                <Check className="w-3 h-3 text-status-running" />
                                                            ) : (
                                                                <Copy className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                                                            )}
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="py-2.5 px-4">{getRoleBadge(user.role)}</td>
                                        <td className="py-2.5 px-4">
                                            {user.twoFactorEnabled ? (
                                                <span className="inline-flex items-center gap-1 text-[11px] text-status-running font-medium" title="2FA Active">
                                                    <ShieldCheck className="w-3.5 h-3.5" />
                                                    <span>2FA On</span>
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1 text-[11px] text-subtle-foreground" title="2FA Disabled">
                                                    <Shield className="w-3.5 h-3.5" />
                                                    <span>Off</span>
                                                </span>
                                            )}
                                        </td>
                                        <td className="py-2.5 px-4">
                                            <span className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-foreground bg-surface-sunken px-2 py-0.5 rounded-sm border border-border">
                                                <Server className="w-3 h-3 text-subtle-foreground" />
                                                {user.serversCount || user._count?.servers || 0}
                                            </span>
                                        </td>
                                        <td className="py-2.5 px-4">
                                            <span
                                                className="font-mono text-[11px] tabular-nums text-muted-foreground"
                                                title={formatQuotaSummary(user.quotas)}
                                            >
                                                {formatQuotaSummary(user.quotas)}
                                            </span>
                                        </td>
                                        <td className="py-2.5 px-4">
                                            <div className="text-[11px] text-foreground">
                                                {formatRelativeTime(user.lastLogin)}
                                            </div>
                                            {user.lastLoginIp && (
                                                <div className="text-[10px] font-mono text-muted-foreground">
                                                    {user.lastLoginIp}
                                                </div>
                                            )}
                                        </td>
                                        <td className="py-2.5 px-4 font-mono text-[11px] tabular-nums text-muted-foreground">
                                            {user.createdAt ? new Date(user.createdAt).toLocaleDateString() : "—"}
                                        </td>
                                        <td className="py-2.5 px-4 text-right relative">
                                            <div className="inline-flex items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenEdit(user)}
                                                    className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-surface-hover rounded-sm transition-colors"
                                                    title="Edit user"
                                                >
                                                    <Edit2 className="w-3.5 h-3.5" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenReset(user)}
                                                    className="p-1.5 text-muted-foreground hover:text-status-pending hover:bg-surface-hover rounded-sm transition-colors"
                                                    title="Reset password"
                                                >
                                                    <Key className="w-3.5 h-3.5" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenActivity(user)}
                                                    className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-surface-hover rounded-sm transition-colors"
                                                    title="Activity log"
                                                >
                                                    <Clock className="w-3.5 h-3.5" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setDeleteUser(user)}
                                                    className="p-1.5 text-muted-foreground hover:text-status-stopped hover:bg-status-stopped-bg rounded-sm transition-colors"
                                                    title="Delete user"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            ) : (
                /* Grid Card View */
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {filteredUsers.map((user) => {
                        const isSelected = selectedUsers.includes(user.id);
                        const initials = (user.name || user.email).slice(0, 2).toUpperCase();

                        return (
                            <div
                                key={user.id}
                                className={`bg-surface border rounded-md p-4 transition-colors relative ${
                                    isSelected
                                        ? "border-primary bg-primary-soft"
                                        : "border-border hover:border-border-strong"
                                }`}
                            >
                                <div className="flex items-start justify-between gap-3 mb-3">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="relative">
                                            <div className="w-10 h-10 rounded-sm bg-surface-sunken border border-border flex items-center justify-center font-mono text-xs font-semibold text-foreground">
                                                {initials}
                                            </div>
                                            <input
                                                type="checkbox"
                                                checked={isSelected}
                                                onChange={() => toggleSelectUser(user.id)}
                                                className="absolute -top-1 -left-1 rounded border-border-strong bg-surface-sunken text-primary focus:ring-0 cursor-pointer"
                                            />
                                        </div>
                                        <div className="min-w-0">
                                            <h3 className="text-sm font-semibold text-foreground truncate">
                                                {user.name}
                                            </h3>
                                            <p className="text-xs text-muted-foreground truncate font-mono">
                                                {user.email}
                                            </p>
                                        </div>
                                    </div>
                                    {getRoleBadge(user.role)}
                                </div>

                                <div className="grid grid-cols-2 gap-2 my-3 p-2.5 bg-surface-sunken border border-border rounded-sm text-[11px]">
                                    <div>
                                        <span className="text-muted-foreground">Servers</span>
                                        <p className="font-mono tabular-nums text-foreground mt-0.5">
                                            {user.serversCount || user._count?.servers || 0}
                                        </p>
                                    </div>
                                    <div>
                                        <span className="text-muted-foreground">Last Login</span>
                                        <p className="font-mono text-foreground mt-0.5">
                                            {formatRelativeTime(user.lastLogin)}
                                        </p>
                                    </div>
                                    <div className="col-span-2 pt-1 border-t border-border/60">
                                        <span className="text-muted-foreground">Quotas</span>
                                        <p className="font-mono tabular-nums text-foreground mt-0.5 truncate">
                                            {formatQuotaSummary(user.quotas)}
                                        </p>
                                    </div>
                                </div>

                                <div className="flex items-center justify-between pt-2 border-t border-border text-xs">
                                    <div className="text-[11px]">
                                        {user.twoFactorEnabled ? (
                                            <span className="text-status-running flex items-center gap-1 font-medium">
                                                <ShieldCheck className="w-3.5 h-3.5" /> 2FA Active
                                            </span>
                                        ) : (
                                            <span className="text-subtle-foreground flex items-center gap-1">
                                                <Shield className="w-3.5 h-3.5" /> 2FA Inactive
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-1">
                                        <button
                                            type="button"
                                            onClick={() => handleOpenEdit(user)}
                                            className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-surface-hover rounded-sm transition-colors"
                                            title="Edit user"
                                        >
                                            <Edit2 className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleOpenReset(user)}
                                            className="p-1.5 text-muted-foreground hover:text-status-pending hover:bg-surface-hover rounded-sm transition-colors"
                                            title="Reset password"
                                        >
                                            <Key className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleOpenActivity(user)}
                                            className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-surface-hover rounded-sm transition-colors"
                                            title="Activity log"
                                        >
                                            <Clock className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setDeleteUser(user)}
                                            className="p-1.5 text-muted-foreground hover:text-status-stopped hover:bg-status-stopped-bg rounded-sm transition-colors"
                                            title="Delete user"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* --- Modals --- */}

            {/* Create / Edit Modal */}
            {isFormOpen && (
                <Modal
                    title={editingUser ? "Edit User Account" : "Create New User"}
                    onClose={() => setIsFormOpen(false)}
                >
                    <form onSubmit={handleSubmitUser} className="space-y-4">
                        <div>
                            <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                                Full Name
                            </label>
                            <input
                                type="text"
                                required
                                value={formName}
                                onChange={(e) => setFormName(e.target.value)}
                                placeholder="e.g. John Doe"
                                className="w-full h-9 bg-surface-sunken border border-border rounded-sm px-3 text-xs text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                                Email Address
                            </label>
                            <input
                                type="email"
                                required
                                value={formEmail}
                                onChange={(e) => setFormEmail(e.target.value)}
                                placeholder="name@domain.com"
                                className="w-full h-9 bg-surface-sunken border border-border rounded-sm px-3 text-xs text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                            />
                        </div>

                        {!editingUser && (
                            <div>
                                <div className="flex items-center justify-between mb-1.5">
                                    <label className="text-xs font-medium text-muted-foreground">
                                        Password
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() => setFormPassword(generateRandomPassword())}
                                        className="text-[11px] text-primary hover:underline"
                                    >
                                        Generate Random
                                    </button>
                                </div>
                                <input
                                    type="password"
                                    autoComplete="new-password"
                                    value={formPassword}
                                    onChange={(e) => setFormPassword(e.target.value)}
                                    placeholder="Optional · leave blank to email a setup link"
                                    className="w-full h-9 bg-surface-sunken border border-border rounded-sm px-3 text-xs text-foreground font-mono focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                                />
                            </div>
                        )}

                        <div>
                            <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                                Account Role
                            </label>
                            <div className="grid grid-cols-2 gap-2">
                                {(["CLIENT", "SUPPORT", "ADMIN", "SUPER_ADMIN"] as UserRoleType[]).map((r) => (
                                    <button
                                        key={r}
                                        type="button"
                                        onClick={() => setFormRole(r)}
                                        className={`p-2.5 rounded-sm border text-left text-xs transition-colors ${
                                            formRole === r
                                                ? "bg-primary-soft border-primary/40 text-foreground"
                                                : "bg-surface-sunken border-border text-muted-foreground hover:text-foreground"
                                        }`}
                                    >
                                        <div className="font-semibold">{r.replace("_", " ")}</div>
                                        <div className="text-[10px] text-muted-foreground mt-0.5">
                                            {r === "CLIENT"
                                                ? "Standard VPS access"
                                                : r === "SUPPORT"
                                                ? "Read & helper tools"
                                                : r === "ADMIN"
                                                ? "Server & user management"
                                                : "Unrestricted platform root"}
                                        </div>
                                    </button>
                                ))}
                            </div>
                        </div>

                        {editingUser && (
                            <div className="pt-2 border-t border-border space-y-2.5">
                                <div className="flex items-center justify-between">
                                    <label className="text-xs font-medium text-muted-foreground">
                                        Resource Quotas
                                    </label>
                                    <span className="text-[10px] text-subtle-foreground">
                                        Leave blank for unlimited
                                    </span>
                                </div>
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                                    <div>
                                        <label className="block text-[10px] text-muted-foreground mb-1">
                                            Max VMs
                                        </label>
                                        <input
                                            type="number"
                                            min={0}
                                            value={formMaxVms}
                                            onChange={(e) => setFormMaxVms(e.target.value)}
                                            placeholder="∞"
                                            className="w-full h-8 bg-surface-sunken border border-border rounded-sm px-2.5 text-xs font-mono tabular-nums text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] text-muted-foreground mb-1">
                                            Max vCPU
                                        </label>
                                        <input
                                            type="number"
                                            min={0}
                                            value={formMaxVcpu}
                                            onChange={(e) => setFormMaxVcpu(e.target.value)}
                                            placeholder="∞"
                                            className="w-full h-8 bg-surface-sunken border border-border rounded-sm px-2.5 text-xs font-mono tabular-nums text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] text-muted-foreground mb-1">
                                            Max RAM (GB)
                                        </label>
                                        <input
                                            type="number"
                                            min={0}
                                            value={formMaxRamGb}
                                            onChange={(e) => setFormMaxRamGb(e.target.value)}
                                            placeholder="∞"
                                            className="w-full h-8 bg-surface-sunken border border-border rounded-sm px-2.5 text-xs font-mono tabular-nums text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] text-muted-foreground mb-1">
                                            Max Disk (GB)
                                        </label>
                                        <input
                                            type="number"
                                            min={0}
                                            value={formMaxDiskGb}
                                            onChange={(e) => setFormMaxDiskGb(e.target.value)}
                                            placeholder="∞"
                                            className="w-full h-8 bg-surface-sunken border border-border rounded-sm px-2.5 text-xs font-mono tabular-nums text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] text-muted-foreground mb-1">
                                            Max Snapshots
                                        </label>
                                        <input
                                            type="number"
                                            min={0}
                                            value={formMaxSnapshots}
                                            onChange={(e) => setFormMaxSnapshots(e.target.value)}
                                            placeholder="∞"
                                            className="w-full h-8 bg-surface-sunken border border-border rounded-sm px-2.5 text-xs font-mono tabular-nums text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                                        />
                                    </div>
                                </div>
                            </div>
                        )}

                        <div className="pt-3 flex justify-end gap-2 border-t border-border">
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setIsFormOpen(false)}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                variant="primary"
                                size="sm"
                                disabled={formBusy}
                            >
                                {formBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                {editingUser ? "Save Changes" : "Create Account"}
                            </Button>
                        </div>
                    </form>
                </Modal>
            )}

            {/* Reset Password Modal */}
            {resetUser && (
                <Modal
                    title="Reset User Password"
                    onClose={() => setResetUser(null)}
                >
                    <form onSubmit={handleResetPassword} className="space-y-4">
                        <div className="p-3 bg-surface-sunken border border-border rounded-sm text-xs text-muted-foreground">
                            Resetting password for <strong className="text-foreground">{resetUser.name}</strong> ({resetUser.email}).
                            All active sessions on their devices will be invalidated immediately.
                        </div>

                        <div>
                            <div className="flex items-center justify-between mb-1.5">
                                <label className="text-xs font-medium text-muted-foreground">
                                    New Password
                                </label>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => copyToClipboard(resetPass, "Password")}
                                        className="text-[11px] text-muted-foreground hover:text-foreground flex items-center gap-1"
                                    >
                                        <Copy className="w-3 h-3" /> Copy
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setResetPass(generateRandomPassword())}
                                        className="text-[11px] text-primary hover:underline"
                                    >
                                        Generate
                                    </button>
                                </div>
                            </div>
                            <input
                                type="text"
                                required
                                value={resetPass}
                                onChange={(e) => setResetPass(e.target.value)}
                                className="w-full h-9 bg-surface-sunken border border-border rounded-sm px-3 text-xs font-mono text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                            />
                        </div>

                        {editingUser && (
                            <div className="pt-2 border-t border-border space-y-2.5">
                                <div className="flex items-center justify-between">
                                    <label className="text-xs font-medium text-muted-foreground">
                                        Resource Quotas
                                    </label>
                                    <span className="text-[10px] text-subtle-foreground">
                                        Leave blank for unlimited
                                    </span>
                                </div>
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                                    <div>
                                        <label className="block text-[10px] text-muted-foreground mb-1">
                                            Max VMs
                                        </label>
                                        <input
                                            type="number"
                                            min={0}
                                            value={formMaxVms}
                                            onChange={(e) => setFormMaxVms(e.target.value)}
                                            placeholder="∞"
                                            className="w-full h-8 bg-surface-sunken border border-border rounded-sm px-2.5 text-xs font-mono tabular-nums text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] text-muted-foreground mb-1">
                                            Max vCPU
                                        </label>
                                        <input
                                            type="number"
                                            min={0}
                                            value={formMaxVcpu}
                                            onChange={(e) => setFormMaxVcpu(e.target.value)}
                                            placeholder="∞"
                                            className="w-full h-8 bg-surface-sunken border border-border rounded-sm px-2.5 text-xs font-mono tabular-nums text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] text-muted-foreground mb-1">
                                            Max RAM (GB)
                                        </label>
                                        <input
                                            type="number"
                                            min={0}
                                            value={formMaxRamGb}
                                            onChange={(e) => setFormMaxRamGb(e.target.value)}
                                            placeholder="∞"
                                            className="w-full h-8 bg-surface-sunken border border-border rounded-sm px-2.5 text-xs font-mono tabular-nums text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] text-muted-foreground mb-1">
                                            Max Disk (GB)
                                        </label>
                                        <input
                                            type="number"
                                            min={0}
                                            value={formMaxDiskGb}
                                            onChange={(e) => setFormMaxDiskGb(e.target.value)}
                                            placeholder="∞"
                                            className="w-full h-8 bg-surface-sunken border border-border rounded-sm px-2.5 text-xs font-mono tabular-nums text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] text-muted-foreground mb-1">
                                            Max Snapshots
                                        </label>
                                        <input
                                            type="number"
                                            min={0}
                                            value={formMaxSnapshots}
                                            onChange={(e) => setFormMaxSnapshots(e.target.value)}
                                            placeholder="∞"
                                            className="w-full h-8 bg-surface-sunken border border-border rounded-sm px-2.5 text-xs font-mono tabular-nums text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                                        />
                                    </div>
                                </div>
                            </div>
                        )}

                        <div className="pt-3 flex justify-end gap-2 border-t border-border">
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setResetUser(null)}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                variant="primary"
                                size="sm"
                                disabled={resetBusy}
                            >
                                {resetBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                Update Password
                            </Button>
                        </div>
                    </form>
                </Modal>
            )}

            {/* Activity Modal */}
            {activityUser && (
                <Modal
                    title={`Activity Log · ${activityUser.name}`}
                    onClose={() => setActivityUser(null)}
                >
                    <div className="space-y-3">
                        <div className="flex items-center justify-between text-xs text-muted-foreground pb-2 border-b border-border">
                            <span>Recent Authentication Events</span>
                            <span className="font-mono tabular-nums">{userActivities.length} logs recorded</span>
                        </div>

                        {loadingActivities ? (
                            <div className="py-8 flex items-center justify-center text-xs text-muted-foreground gap-2">
                                <Loader2 className="w-4 h-4 animate-spin text-primary" /> Loading events…
                            </div>
                        ) : userActivities.length === 0 ? (
                            <div className="py-8 text-center text-xs text-muted-foreground">
                                No recent activity recorded for this account.
                            </div>
                        ) : (
                            <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
                                {userActivities.map((act) => (
                                    <div
                                        key={act.id}
                                        className="p-2.5 bg-surface-sunken border border-border rounded-sm text-xs space-y-1"
                                    >
                                        <div className="flex items-center justify-between">
                                            <span
                                                className={`font-semibold ${
                                                    act.action === "Login"
                                                        ? "text-status-running"
                                                        : "text-status-stopped"
                                                }`}
                                            >
                                                {act.action}
                                            </span>
                                            <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                                                {new Date(act.timestamp).toLocaleString()}
                                            </span>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-x-3 text-[11px] text-muted-foreground">
                                            {act.ipAddress && <span>IP: <span className="font-mono text-foreground">{act.ipAddress}</span></span>}
                                            {act.details && <span className="text-status-stopped">{act.details}</span>}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </Modal>
            )}

            {/* Delete Modal */}
            {deleteUser && (
                <Modal
                    title="Confirm Account Deletion"
                    onClose={() => setDeleteUser(null)}
                >
                    <div className="space-y-4">
                        <p className="text-xs text-muted-foreground">
                            Are you sure you want to permanently delete the account for{" "}
                            <strong className="text-foreground">{deleteUser.name}</strong> ({deleteUser.email})?
                        </p>

                        {(deleteUser.serversCount || deleteUser._count?.servers || 0) > 0 && (
                            <div className="p-3 bg-status-stopped-bg border border-status-stopped/25 rounded-sm text-xs text-status-stopped">
                                Warning: This user owns {deleteUser.serversCount || deleteUser._count?.servers} assigned server(s).
                                The system requires servers to be reassigned or deleted before this user account can be removed.
                            </div>
                        )}

                        {editingUser && (
                            <div className="pt-2 border-t border-border space-y-2.5">
                                <div className="flex items-center justify-between">
                                    <label className="text-xs font-medium text-muted-foreground">
                                        Resource Quotas
                                    </label>
                                    <span className="text-[10px] text-subtle-foreground">
                                        Leave blank for unlimited
                                    </span>
                                </div>
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                                    <div>
                                        <label className="block text-[10px] text-muted-foreground mb-1">
                                            Max VMs
                                        </label>
                                        <input
                                            type="number"
                                            min={0}
                                            value={formMaxVms}
                                            onChange={(e) => setFormMaxVms(e.target.value)}
                                            placeholder="∞"
                                            className="w-full h-8 bg-surface-sunken border border-border rounded-sm px-2.5 text-xs font-mono tabular-nums text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] text-muted-foreground mb-1">
                                            Max vCPU
                                        </label>
                                        <input
                                            type="number"
                                            min={0}
                                            value={formMaxVcpu}
                                            onChange={(e) => setFormMaxVcpu(e.target.value)}
                                            placeholder="∞"
                                            className="w-full h-8 bg-surface-sunken border border-border rounded-sm px-2.5 text-xs font-mono tabular-nums text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] text-muted-foreground mb-1">
                                            Max RAM (GB)
                                        </label>
                                        <input
                                            type="number"
                                            min={0}
                                            value={formMaxRamGb}
                                            onChange={(e) => setFormMaxRamGb(e.target.value)}
                                            placeholder="∞"
                                            className="w-full h-8 bg-surface-sunken border border-border rounded-sm px-2.5 text-xs font-mono tabular-nums text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] text-muted-foreground mb-1">
                                            Max Disk (GB)
                                        </label>
                                        <input
                                            type="number"
                                            min={0}
                                            value={formMaxDiskGb}
                                            onChange={(e) => setFormMaxDiskGb(e.target.value)}
                                            placeholder="∞"
                                            className="w-full h-8 bg-surface-sunken border border-border rounded-sm px-2.5 text-xs font-mono tabular-nums text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] text-muted-foreground mb-1">
                                            Max Snapshots
                                        </label>
                                        <input
                                            type="number"
                                            min={0}
                                            value={formMaxSnapshots}
                                            onChange={(e) => setFormMaxSnapshots(e.target.value)}
                                            placeholder="∞"
                                            className="w-full h-8 bg-surface-sunken border border-border rounded-sm px-2.5 text-xs font-mono tabular-nums text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                                        />
                                    </div>
                                </div>
                            </div>
                        )}

                        <div className="pt-3 flex justify-end gap-2 border-t border-border">
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setDeleteUser(null)}
                            >
                                Cancel
                            </Button>
                            <Button
                                type="button"
                                variant="danger"
                                size="sm"
                                onClick={handleDelete}
                                disabled={deleteBusy}
                            >
                                {deleteBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                Delete User
                            </Button>
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    );
}

// --- Reusable Modal Component ---
function Modal({
    title,
    onClose,
    children,
}: {
    title: string;
    onClose: () => void;
    children: React.ReactNode;
}) {
    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-[2px] z-50 flex items-center justify-center p-4">
            <div className="bg-surface-elevated w-full max-w-md rounded-lg border border-border-strong shadow-lg overflow-hidden">
                <div className="flex justify-between items-center px-5 py-4 border-b border-border">
                    <h3 className="text-sm font-semibold text-foreground">{title}</h3>
                    <button
                        type="button"
                        onClick={onClose}
                        className="text-muted-foreground hover:text-foreground p-1 hover:bg-surface-hover rounded-sm transition-colors"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>
                <div className="p-5">{children}</div>
            </div>
        </div>
    );
}
