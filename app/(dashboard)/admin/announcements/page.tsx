"use client";

import { useCallback, useEffect, useState } from "react";
import {
    Loader2,
    Megaphone,
    Plus,
    RefreshCw,
    Trash2,
} from "lucide-react";
import { Badge } from "@/app/components/ui/badge";
import { Button } from "@/app/components/ui/button";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/app/components/ui/card";
import {
    ConfirmDialog,
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/app/components/ui/dialog";
import { Input } from "@/app/components/ui/input";
import { EmptyState, InlineErrorPanel } from "@/app/components/ui/primitives";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/app/components/ui/select";
import { Switch } from "@/app/components/ui/switch";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/app/components/ui/table";

type AnnouncementScope = "all" | "client" | "admin";

interface AnnouncementItem {
    id: string;
    title: string;
    body: string;
    active: boolean;
    scope: AnnouncementScope;
    createdAt: string;
    expiresAt: string | null;
}

const SCOPE_LABELS: Record<AnnouncementScope, string> = {
    all: "All Users",
    client: "Clients",
    admin: "Admins",
};

function getScopeVariant(scope: AnnouncementScope) {
    if (scope === "admin") return "pending" as const;
    if (scope === "client") return "primary" as const;
    return "secondary" as const;
}

export default function AdminAnnouncementsPage() {
    const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [togglingId, setTogglingId] = useState<string | null>(null);

    const [createOpen, setCreateOpen] = useState(false);
    const [creating, setCreating] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);

    const [title, setTitle] = useState("");
    const [body, setBody] = useState("");
    const [scope, setScope] = useState<AnnouncementScope>("all");
    const [active, setActive] = useState(true);
    const [expiresAt, setExpiresAt] = useState("");

    const [deleteTarget, setDeleteTarget] = useState<AnnouncementItem | null>(null);
    const [deleting, setDeleting] = useState(false);

    const fetchAnnouncements = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await fetch("/api/admin/announcements", { cache: "no-store" });
            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.error || `Failed to load announcements (${res.status})`);
            }
            const data = await res.json();
            setAnnouncements(Array.isArray(data) ? data : []);
        } catch (err: any) {
            setError(err?.message || "Failed to load announcements");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchAnnouncements();
    }, [fetchAnnouncements]);

    const resetForm = () => {
        setTitle("");
        setBody("");
        setScope("all");
        setActive(true);
        setExpiresAt("");
        setFormError(null);
    };

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        setCreating(true);
        setFormError(null);

        try {
            const payload = {
                title: title.trim(),
                body: body.trim(),
                scope,
                active,
                expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
            };

            const res = await fetch("/api/admin/announcements", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                throw new Error(data.error || "Failed to create announcement");
            }

            setAnnouncements((prev) => [data, ...prev]);
            setCreateOpen(false);
            resetForm();
        } catch (err: any) {
            setFormError(err?.message || "Failed to create announcement");
        } finally {
            setCreating(false);
        }
    };

    const handleToggleActive = async (item: AnnouncementItem, nextActive: boolean) => {
        setTogglingId(item.id);
        setError(null);
        try {
            const res = await fetch("/api/admin/announcements", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id: item.id, active: nextActive }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                throw new Error(data.error || "Failed to update announcement");
            }
            setAnnouncements((prev) =>
                prev.map((a) => (a.id === item.id ? { ...a, active: data.active } : a)),
            );
        } catch (err: any) {
            setError(err?.message || "Failed to update announcement");
        } finally {
            setTogglingId(null);
        }
    };

    const handleDelete = async () => {
        if (!deleteTarget) return;
        setDeleting(true);
        try {
            const res = await fetch(
                `/api/admin/announcements?id=${encodeURIComponent(deleteTarget.id)}`,
                { method: "DELETE" },
            );
            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.error || "Failed to delete announcement");
            }
            setAnnouncements((prev) => prev.filter((a) => a.id !== deleteTarget.id));
            setDeleteTarget(null);
        } catch (err: any) {
            setError(err?.message || "Failed to delete announcement");
            setDeleteTarget(null);
        } finally {
            setDeleting(false);
        }
    };

    const activeCount = announcements.filter((a) => a.active).length;

    return (
        <div className="space-y-6 t-page-enter">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-xl font-semibold tracking-tight text-foreground">
                        System Announcements
                    </h1>
                    <p className="text-xs text-muted-foreground mt-0.5">
                        Broadcast maintenance notices, platform updates, and operational alerts.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={fetchAnnouncements}
                        disabled={loading}
                    >
                        <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                        Refresh
                    </Button>
                    <Button
                        variant="primary"
                        size="sm"
                        onClick={() => {
                            resetForm();
                            setCreateOpen(true);
                        }}
                    >
                        <Plus className="h-3.5 w-3.5" />
                        Create Announcement
                    </Button>
                </div>
            </div>

            {error && <InlineErrorPanel message={error} onRetry={fetchAnnouncements} />}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Card className="p-4">
                    <div className="text-[11px] font-medium uppercase tracking-wider text-subtle-foreground">
                        Total Announcements
                    </div>
                    <div className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                        {announcements.length}
                    </div>
                </Card>
                <Card className="p-4">
                    <div className="text-[11px] font-medium uppercase tracking-wider text-subtle-foreground">
                        Currently Active
                    </div>
                    <div className="mt-1 text-2xl font-semibold tabular-nums text-status-running">
                        {activeCount}
                    </div>
                </Card>
                <Card className="p-4">
                    <div className="text-[11px] font-medium uppercase tracking-wider text-subtle-foreground">
                        Scheduled Expirations
                    </div>
                    <div className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                        {announcements.filter((a) => Boolean(a.expiresAt)).length}
                    </div>
                </Card>
            </div>

            <Card>
                <CardHeader className="border-b border-border pb-4">
                    <CardTitle className="text-sm">Announcements</CardTitle>
                    <CardDescription className="text-xs">
                        Toggle visibility inline or remove expired notices.
                    </CardDescription>
                </CardHeader>

                <CardContent className="p-0">
                    {loading ? (
                        <div className="flex items-center justify-center gap-2 py-14 text-xs text-muted-foreground">
                            <Loader2 className="h-4 w-4 animate-spin text-primary" />
                            Loading announcements...
                        </div>
                    ) : announcements.length === 0 ? (
                        <div className="p-6">
                            <EmptyState
                                icon={<Megaphone className="h-5 w-5" />}
                                title="No announcements"
                                description="Create a system announcement to notify clients or administrators."
                                action={
                                    <Button
                                        size="sm"
                                        variant="primary"
                                        onClick={() => {
                                            resetForm();
                                            setCreateOpen(true);
                                        }}
                                    >
                                        <Plus className="h-3.5 w-3.5" />
                                        Create Announcement
                                    </Button>
                                }
                            />
                        </div>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Announcement</TableHead>
                                    <TableHead>Audience</TableHead>
                                    <TableHead>Created</TableHead>
                                    <TableHead>Expires</TableHead>
                                    <TableHead>Active</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {announcements.map((item) => {
                                    const isExpired =
                                        item.expiresAt !== null &&
                                        new Date(item.expiresAt).getTime() <= Date.now();
                                    return (
                                        <TableRow key={item.id}>
                                            <TableCell className="max-w-md">
                                                <div className="font-medium text-foreground">
                                                    {item.title}
                                                </div>
                                                <div className="mt-0.5 text-xs text-muted-foreground line-clamp-2">
                                                    {item.body}
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant={getScopeVariant(item.scope)}>
                                                    {SCOPE_LABELS[item.scope] || item.scope}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="whitespace-nowrap font-mono text-[11px] tabular-nums text-muted-foreground">
                                                {new Date(item.createdAt).toLocaleDateString()}
                                            </TableCell>
                                            <TableCell className="whitespace-nowrap font-mono text-[11px] tabular-nums">
                                                {item.expiresAt ? (
                                                    <span
                                                        className={
                                                            isExpired
                                                                ? "text-status-stopped"
                                                                : "text-muted-foreground"
                                                        }
                                                    >
                                                        {new Date(item.expiresAt).toLocaleString()}
                                                    </span>
                                                ) : (
                                                    <span className="text-subtle-foreground">Never</span>
                                                )}
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex items-center gap-2">
                                                    <Switch
                                                        checked={item.active}
                                                        disabled={togglingId === item.id}
                                                        onCheckedChange={(checked) =>
                                                            handleToggleActive(item, checked)
                                                        }
                                                        aria-label={`Toggle ${item.title}`}
                                                    />
                                                    <span className="text-[11px] text-muted-foreground">
                                                        {item.active ? "On" : "Off"}
                                                    </span>
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    aria-label={`Delete ${item.title}`}
                                                    onClick={() => setDeleteTarget(item)}
                                                    className="h-7 w-7 text-muted-foreground hover:text-status-stopped"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    )}
                </CardContent>
            </Card>

            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Create Announcement</DialogTitle>
                        <DialogDescription>
                            Publish a banner notice to the selected dashboard audience.
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={handleCreate} className="space-y-4">
                        {formError && (
                            <div className="rounded-sm border border-status-stopped/30 bg-status-stopped-bg px-3 py-2 text-xs text-status-stopped">
                                {formError}
                            </div>
                        )}

                        <div>
                            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                                Title
                            </label>
                            <Input
                                required
                                maxLength={160}
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                placeholder="e.g. Scheduled Node Maintenance"
                            />
                        </div>

                        <div>
                            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                                Message
                            </label>
                            <textarea
                                required
                                rows={4}
                                maxLength={5000}
                                value={body}
                                onChange={(e) => setBody(e.target.value)}
                                placeholder="Describe the maintenance window, impact, or update..."
                                className="w-full rounded-sm border border-border bg-surface-sunken px-3 py-2 text-xs text-foreground placeholder:text-subtle-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                            />
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                                    Audience Scope
                                </label>
                                <Select
                                    value={scope}
                                    onValueChange={(v) => setScope(v as AnnouncementScope)}
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">All Users</SelectItem>
                                        <SelectItem value="client">Clients Only</SelectItem>
                                        <SelectItem value="admin">Admins Only</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            <div>
                                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                                    Expires At (Optional)
                                </label>
                                <Input
                                    type="datetime-local"
                                    value={expiresAt}
                                    onChange={(e) => setExpiresAt(e.target.value)}
                                    className="font-mono text-xs"
                                />
                            </div>
                        </div>

                        <div className="flex items-center justify-between rounded-sm border border-border bg-surface-sunken px-3 py-2.5">
                            <div>
                                <div className="text-xs font-medium text-foreground">
                                    Publish Immediately
                                </div>
                                <div className="text-[11px] text-muted-foreground">
                                    Show this announcement right away
                                </div>
                            </div>
                            <Switch checked={active} onCheckedChange={setActive} />
                        </div>

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setCreateOpen(false)}
                            >
                                Cancel
                            </Button>
                            <Button type="submit" variant="primary" size="sm" disabled={creating}>
                                {creating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                                Create Announcement
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <ConfirmDialog
                open={Boolean(deleteTarget)}
                onCancel={() => setDeleteTarget(null)}
                title="Delete Announcement"
                description={
                    deleteTarget
                        ? `Permanently delete "${deleteTarget.title}"? It will immediately disappear for all users.`
                        : ""
                }
                confirmLabel="Delete Announcement"
                danger
                loading={deleting}
                onConfirm={handleDelete}
            />
        </div>
    );
}
