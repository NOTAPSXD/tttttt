"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
    Check,
    Copy,
    KeyRound,
    Plus,
    RefreshCw,
    Shield,
    Trash2,
} from "lucide-react";
import { Input } from "@/app/components/ui/input";
import { Badge } from "@/app/components/ui/badge";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/app/components/ui/dialog";

interface AdminKeyItem {
    id: string;
    name: string;
    prefix: string;
    kind: "user" | "admin";
    scopes: string[];
    allowedIps: string[];
    usageCount: number;
    lastUsedAt: string | null;
    expiresAt: string | null;
    revokedAt: string | null;
    active: boolean;
    ownerName: string;
    ownerEmail: string | null;
    ownerRole: string | null;
}

export default function AdminApiKeysPage() {
    const [keys, setKeys] = useState<AdminKeyItem[]>([]);
    const [stats, setStats] = useState({ total: 0, active: 0, adminActive: 0, userActive: 0, revoked: 0 });
    const [adminScopes, setAdminScopes] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);

    const [createOpen, setCreateOpen] = useState(false);
    const [creating, setCreating] = useState(false);
    const [name, setName] = useState("");
    const [selectedScopes, setSelectedScopes] = useState<string[]>(["admin:*"]);
    const [allowedIps, setAllowedIps] = useState("");
    const [expiresInDays, setExpiresInDays] = useState("90");

    const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetch("/api/admin/api-keys", { cache: "no-store" });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to load keys");
            setKeys(data.keys || []);
            setStats(data.stats || { total: 0, active: 0, adminActive: 0, userActive: 0, revoked: 0 });
            setAdminScopes(data.adminScopes || []);
        } catch (err: any) {
            toast.error(err.message || "Could not load API keys");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const toggleScope = (scope: string) => {
        setSelectedScopes((prev) =>
            prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
        );
    };

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!name.trim()) return toast.error("Enter a key name.");
        setCreating(true);
        try {
            const res = await fetch("/api/admin/api-keys", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: name.trim(),
                    kind: "admin",
                    scopes: selectedScopes,
                    allowedIps,
                    expiresInDays,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to create key");
            setRevealedSecret(data.secret);
            setCreateOpen(false);
            setName("");
            setAllowedIps("");
            toast.success("Admin API key created");
            await load();
        } catch (err: any) {
            toast.error(err.message || "Create failed");
        } finally {
            setCreating(false);
        }
    };

    const handleRevoke = async (k: AdminKeyItem) => {
        if (!confirm(`Revoke ${k.kind} key "${k.name}" (${k.ownerName})?`)) return;
        try {
            const res = await fetch(`/api/admin/api-keys/${k.id}`, { method: "DELETE" });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Revoke failed");
            toast.success("Key revoked");
            await load();
        } catch (err: any) {
            toast.error(err.message || "Revoke failed");
        }
    };

    const copySecret = async (val: string) => {
        await navigator.clipboard.writeText(val);
        setCopied(true);
        toast.success("Copied to clipboard");
        setTimeout(() => setCopied(false), 1800);
    };

    return (
        <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
                        <Shield className="h-5 w-5 text-orange-500" />
                        Admin API Keys
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Manage automation keys (`ch_admin_…`) and audit or revoke customer reseller keys (`ch_live_…`).
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <button type="button" onClick={load} className="ch-btn-3d" disabled={loading}>
                        <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
                    </button>
                    <button type="button" onClick={() => setCreateOpen(true)} className="ch-btn-3d ch-btn-3d-primary">
                        <Plus className="h-3.5 w-3.5" /> New Admin Key
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                    ["Active Keys", stats.active],
                    ["Admin Keys", stats.adminActive],
                    ["Reseller Keys", stats.userActive],
                    ["Revoked", stats.revoked],
                ].map(([label, val]) => (
                    <div key={String(label)} className="ch-panel-depth rounded-xl p-4">
                        <p className="text-xs text-muted-foreground">{label}</p>
                        <p className="mt-1 text-2xl font-semibold tabular-nums">{val}</p>
                    </div>
                ))}
            </div>

            {revealedSecret && (
                <div className="ch-panel-depth rounded-xl border-emerald-500/40 bg-emerald-500/5 p-4">
                    <div className="flex items-center justify-between">
                        <p className="text-sm font-semibold text-emerald-400">
                            Admin key created — copy immediately (shown once)
                        </p>
                        <button type="button" onClick={() => setRevealedSecret(null)} className="text-xs text-muted-foreground">
                            Dismiss
                        </button>
                    </div>
                    <div className="ch-console-tray mt-3 flex items-center gap-2 rounded-lg px-3 py-2">
                        <code className="flex-1 overflow-x-auto font-mono text-xs text-emerald-300">{revealedSecret}</code>
                        <button type="button" onClick={() => copySecret(revealedSecret)} className="ch-btn-3d ch-btn-3d-start">
                            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                            {copied ? "Copied" : "Copy"}
                        </button>
                    </div>
                </div>
            )}

            <div className="ch-panel-depth overflow-hidden rounded-xl">
                <div className="border-b border-border px-4 py-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    All Panel API Keys ({keys.length})
                </div>
                {loading ? (
                    <div className="p-8 text-center text-sm text-muted-foreground">Loading...</div>
                ) : keys.length === 0 ? (
                    <div className="p-10 text-center text-sm text-muted-foreground">
                        <KeyRound className="mx-auto mb-2 h-8 w-8 opacity-40" />
                        No API keys issued yet.
                    </div>
                ) : (
                    <div className="divide-y divide-border">
                        {keys.map((k) => (
                            <div key={k.id} className="flex flex-wrap items-center justify-between gap-4 px-4 py-3">
                                <div className="min-w-0 space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-sm font-semibold">{k.name}</span>
                                        <code className="rounded bg-surface-sunken px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                                            {k.prefix}…
                                        </code>
                                        <Badge className={k.kind === "admin" ? "bg-orange-500/15 text-orange-400" : "bg-blue-500/15 text-blue-400"}>
                                            {k.kind}
                                        </Badge>
                                        {k.active ? (
                                            <Badge className="bg-emerald-500/15 text-emerald-400">Active</Badge>
                                        ) : (
                                            <Badge className="bg-red-500/15 text-red-400">{k.revokedAt ? "Revoked" : "Expired"}</Badge>
                                        )}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
                                        <span>Owner: {k.ownerName} ({k.ownerEmail || "—"})</span>
                                        <span>• {k.usageCount} reqs</span>
                                        <span>• {k.scopes.join(", ")}</span>
                                        {k.lastUsedAt && <span>• Last {new Date(k.lastUsedAt).toLocaleString()}</span>}
                                    </div>
                                </div>
                                {k.active && (
                                    <button type="button" onClick={() => handleRevoke(k)} className="ch-btn-3d ch-btn-3d-kill">
                                        <Trash2 className="h-3.5 w-3.5" /> Revoke
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>

            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Create Admin Automation Key</DialogTitle>
                        <DialogDescription>
                            Works on `/api/admin/*` endpoints alongside your session and legacy env key.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleCreate} className="space-y-4">
                        <div className="space-y-1.5">
                            <label className="text-xs font-medium text-muted-foreground">Key Name</label>
                            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. CrateHost Automation Bot" required />
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-xs font-medium text-muted-foreground">Scopes</label>
                            <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-border bg-surface-sunken p-3">
                                {adminScopes.map((scope) => (
                                    <label key={scope} className="flex cursor-pointer items-center gap-2 text-[11px]">
                                        <input
                                            type="checkbox"
                                            checked={selectedScopes.includes(scope)}
                                            onChange={() => toggleScope(scope)}
                                            className="accent-orange-500"
                                        />
                                        <code className="font-mono">{scope}</code>
                                    </label>
                                ))}
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                                <label className="text-xs font-medium text-muted-foreground">Allowed IPs (optional)</label>
                                <Input value={allowedIps} onChange={(e) => setAllowedIps(e.target.value)} placeholder="1.2.3.4" />
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-xs font-medium text-muted-foreground">Expiry</label>
                                <select
                                    value={expiresInDays}
                                    onChange={(e) => setExpiresInDays(e.target.value)}
                                    className="h-9 w-full rounded-md border border-border bg-surface px-3 text-xs"
                                >
                                    <option value="30">30 days</option>
                                    <option value="90">90 days</option>
                                    <option value="180">180 days</option>
                                    <option value="365">1 year</option>
                                    <option value="never">Never expire</option>
                                </select>
                            </div>
                        </div>
                        <DialogFooter>
                            <button type="button" onClick={() => setCreateOpen(false)} className="ch-btn-3d">Cancel</button>
                            <button type="submit" disabled={creating} className="ch-btn-3d ch-btn-3d-primary">
                                {creating ? "Creating..." : "Create Admin Key"}
                            </button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}
