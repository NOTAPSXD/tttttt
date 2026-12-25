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
    Terminal,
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

interface ApiKeyItem {
    id: string;
    name: string;
    prefix: string;
    kind: "user" | "admin";
    scopes: string[];
    allowedServerIds: string[];
    allowedIps: string[];
    usageCount: number;
    lastUsedAt: string | null;
    lastUsedIp: string | null;
    expiresAt: string | null;
    revokedAt: string | null;
    createdAt: string | null;
    active: boolean;
}

interface ServerOption {
    id: string;
    name: string;
    hostname: string | null;
    ip: string | null;
    status: string;
}

const SCOPE_LABELS: Record<string, string> = {
    "servers:read": "Read servers & metadata",
    "servers:stats": "Read live CPU / RAM / net stats",
    "servers:power": "Power controls (start, stop, restart)",
    "servers:password": "Reset root password",
    "servers:vnc": "Request VNC console link",
    "servers:rebuild": "Rebuild OS (destructive)",
};

export default function ClientApiKeysPage() {
    const [keys, setKeys] = useState<ApiKeyItem[]>([]);
    const [servers, setServers] = useState<ServerOption[]>([]);
    const [availableScopes, setAvailableScopes] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);

    const [createOpen, setCreateOpen] = useState(false);
    const [creating, setCreating] = useState(false);
    const [name, setName] = useState("");
    const [selectedScopes, setSelectedScopes] = useState<string[]>([
        "servers:read",
        "servers:stats",
        "servers:power",
    ]);
    const [selectedServers, setSelectedServers] = useState<string[]>([]);
    const [allowedIps, setAllowedIps] = useState("");
    const [expiresInDays, setExpiresInDays] = useState("never");

    const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetch("/api/user/api-keys", { cache: "no-store" });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to load API keys");
            setKeys(data.keys || []);
            setServers(data.servers || []);
            setAvailableScopes(data.availableScopes || []);
        } catch (e: any) {
            toast.error(e.message || "Could not load API keys");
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

    const toggleServer = (id: string) => {
        setSelectedServers((prev) =>
            prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
        );
    };

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!name.trim()) return toast.error("Enter a key name.");
        if (selectedScopes.length === 0) return toast.error("Select at least one scope.");
        setCreating(true);
        try {
            const res = await fetch("/api/user/api-keys", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: name.trim(),
                    scopes: selectedScopes,
                    allowedServerIds: selectedServers,
                    allowedIps,
                    expiresInDays,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Could not create key");
            setRevealedSecret(data.secret);
            setCreateOpen(false);
            setName("");
            setSelectedServers([]);
            setAllowedIps("");
            setExpiresInDays("never");
            toast.success("API key created");
            await load();
        } catch (err: any) {
            toast.error(err.message || "Failed to create API key");
        } finally {
            setCreating(false);
        }
    };

    const handleRevoke = async (k: ApiKeyItem) => {
        if (!confirm(`Revoke API key "${k.name}" (${k.prefix}…)? Any integration using it will stop working immediately.`)) {
            return;
        }
        try {
            const res = await fetch(`/api/user/api-keys/${k.id}`, { method: "DELETE" });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Revoke failed");
            toast.success("API key revoked");
            await load();
        } catch (err: any) {
            toast.error(err.message || "Revoke failed");
        }
    };

    const copySecret = async (val: string) => {
        try {
            await navigator.clipboard.writeText(val);
            setCopied(true);
            toast.success("Copied to clipboard");
            setTimeout(() => setCopied(false), 1800);
        } catch {
            toast.error("Could not copy");
        }
    };

    const baseUrl = typeof window !== "undefined" ? window.location.origin : "https://vps.cratehost.in";

    return (
        <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
                        <KeyRound className="h-5 w-5 text-orange-500" />
                        API Keys & Reseller API
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Create scoped API keys to automate or resell your VPS servers safely via REST API.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <button type="button" onClick={load} className="ch-btn-3d" disabled={loading}>
                        <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
                    </button>
                    <button type="button" onClick={() => setCreateOpen(true)} className="ch-btn-3d ch-btn-3d-primary">
                        <Plus className="h-3.5 w-3.5" /> Create API Key
                    </button>
                </div>
            </div>

            {revealedSecret && (
                <div className="ch-panel-depth rounded-xl border-emerald-500/40 bg-emerald-500/5 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                            <p className="text-sm font-semibold text-emerald-400">
                                New API key created — copy it now
                            </p>
                            <p className="text-xs text-muted-foreground">
                                For security, we only store a SHA-256 hash. You will not be able to see this secret again.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => setRevealedSecret(null)}
                            className="text-xs text-muted-foreground hover:text-foreground"
                        >
                            Dismiss
                        </button>
                    </div>
                    <div className="ch-console-tray mt-3 flex items-center gap-2 rounded-lg px-3 py-2">
                        <code className="flex-1 overflow-x-auto font-mono text-xs text-emerald-300">
                            {revealedSecret}
                        </code>
                        <button type="button" onClick={() => copySecret(revealedSecret)} className="ch-btn-3d ch-btn-3d-start">
                            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                            {copied ? "Copied" : "Copy"}
                        </button>
                    </div>
                </div>
            )}

            <div className="ch-panel-depth overflow-hidden rounded-xl">
                <div className="border-b border-border px-4 py-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Your API Keys ({keys.filter((k) => k.active).length} active / {keys.length} total)
                </div>
                {loading ? (
                    <div className="p-8 text-center text-sm text-muted-foreground">Loading API keys...</div>
                ) : keys.length === 0 ? (
                    <div className="p-10 text-center">
                        <KeyRound className="mx-auto mb-2 h-8 w-8 text-muted-foreground/50" />
                        <p className="text-sm font-medium">No API keys yet</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                            Generate a scoped key to connect WHMCS, Paymenter, Discord bots, or custom reseller panels.
                        </p>
                    </div>
                ) : (
                    <div className="divide-y divide-border">
                        {keys.map((k) => (
                            <div key={k.id} className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5">
                                <div className="min-w-0 space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-sm font-semibold">{k.name}</span>
                                        <code className="rounded bg-surface-sunken px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                                            {k.prefix}…
                                        </code>
                                        {k.active ? (
                                            <Badge className="bg-emerald-500/15 text-emerald-400">Active</Badge>
                                        ) : k.revokedAt ? (
                                            <Badge className="bg-red-500/15 text-red-400">Revoked</Badge>
                                        ) : (
                                            <Badge className="bg-amber-500/15 text-amber-400">Expired</Badge>
                                        )}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                                        <span>Scopes: {k.scopes.join(", ")}</span>
                                        <span>• {k.usageCount} requests</span>
                                        {k.lastUsedAt && (
                                            <span>• Last used {new Date(k.lastUsedAt).toLocaleString()}</span>
                                        )}
                                        {k.allowedServerIds.length > 0 && (
                                            <span>• Restricted to {k.allowedServerIds.length} server(s)</span>
                                        )}
                                        {k.allowedIps.length > 0 && (
                                            <span>• IP allowlist: {k.allowedIps.join(", ")}</span>
                                        )}
                                        {k.expiresAt && (
                                            <span>• Expires {new Date(k.expiresAt).toLocaleDateString()}</span>
                                        )}
                                    </div>
                                </div>
                                {k.active && (
                                    <button
                                        type="button"
                                        onClick={() => handleRevoke(k)}
                                        className="ch-btn-3d ch-btn-3d-kill"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" /> Revoke
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>

            <div className="ch-panel-depth space-y-3 rounded-xl p-5">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                    <Terminal className="h-4 w-4 text-orange-500" />
                    Quick Start (Reseller REST API v1)
                </h2>
                <p className="text-xs text-muted-foreground">
                    Pass your key in <code className="rounded bg-surface-sunken px-1 py-0.5 font-mono">Authorization: Bearer ch_live_…</code> or{" "}
                    <code className="rounded bg-surface-sunken px-1 py-0.5 font-mono">x-api-key</code>.
                </p>
                <div className="ch-console-tray overflow-x-auto rounded-lg p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
{`# List your servers
curl -H "Authorization: Bearer ch_live_YOUR_KEY" ${baseUrl}/api/v1/servers

# Live stats
curl -H "Authorization: Bearer ch_live_YOUR_KEY" ${baseUrl}/api/v1/servers/<SERVER_ID>/stats

# Power action (boot | shutdown | powerOff | restart)
curl -X POST -H "Authorization: Bearer ch_live_YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"action":"restart"}' \\
  ${baseUrl}/api/v1/servers/<SERVER_ID>/power`}
                </div>
                <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <Shield className="h-3.5 w-3.5 text-emerald-500" />
                    Keys are scoped strictly to your own servers and rate-limited per key. Never expose keys in frontend/browser code.
                </p>
            </div>

            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Create API Key</DialogTitle>
                        <DialogDescription>
                            Choose minimal permissions. Raw key is shown once after creation.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleCreate} className="space-y-4">
                        <div className="space-y-1.5">
                            <label className="text-xs font-medium text-muted-foreground">Key Name</label>
                            <Input
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="e.g. WHMCS Reseller Bot"
                                required
                                maxLength={80}
                            />
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-xs font-medium text-muted-foreground">Permissions (Scopes)</label>
                            <div className="grid grid-cols-1 gap-2 rounded-lg border border-border bg-surface-sunken p-3 sm:grid-cols-2">
                                {availableScopes.map((scope) => (
                                    <label key={scope} className="flex cursor-pointer items-start gap-2 text-xs">
                                        <input
                                            type="checkbox"
                                            checked={selectedScopes.includes(scope)}
                                            onChange={() => toggleScope(scope)}
                                            className="mt-0.5 accent-orange-500"
                                        />
                                        <span>
                                            <code className="font-mono text-[11px] font-medium">{scope}</code>
                                            <span className="block text-[10px] text-muted-foreground">
                                                {SCOPE_LABELS[scope] || scope}
                                            </span>
                                        </span>
                                    </label>
                                ))}
                            </div>
                        </div>

                        {servers.length > 0 && (
                            <div className="space-y-1.5">
                                <label className="text-xs font-medium text-muted-foreground">
                                    Restrict to Specific Servers (optional — empty = all your servers)
                                </label>
                                <div className="max-h-32 space-y-1 overflow-y-auto rounded-lg border border-border bg-surface-sunken p-2.5">
                                    {servers.map((s) => (
                                        <label key={s.id} className="flex cursor-pointer items-center gap-2 text-xs">
                                            <input
                                                type="checkbox"
                                                checked={selectedServers.includes(s.id)}
                                                onChange={() => toggleServer(s.id)}
                                                className="accent-orange-500"
                                            />
                                            <span className="truncate font-medium">{s.name}</span>
                                            {s.ip && <code className="font-mono text-[10px] text-muted-foreground">{s.ip}</code>}
                                        </label>
                                    ))}
                                </div>
                            </div>
                        )}

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div className="space-y-1.5">
                                <label className="text-xs font-medium text-muted-foreground">Allowed IPs (optional)</label>
                                <Input
                                    value={allowedIps}
                                    onChange={(e) => setAllowedIps(e.target.value)}
                                    placeholder="1.2.3.4, 5.6.7.8"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-xs font-medium text-muted-foreground">Expiry</label>
                                <select
                                    value={expiresInDays}
                                    onChange={(e) => setExpiresInDays(e.target.value)}
                                    className="h-9 w-full rounded-md border border-border bg-surface px-3 text-xs"
                                >
                                    <option value="never">Never expire</option>
                                    <option value="30">30 days</option>
                                    <option value="90">90 days</option>
                                    <option value="180">180 days</option>
                                    <option value="365">1 year</option>
                                </select>
                            </div>
                        </div>

                        <DialogFooter>
                            <button type="button" onClick={() => setCreateOpen(false)} className="ch-btn-3d">
                                Cancel
                            </button>
                            <button type="submit" disabled={creating} className="ch-btn-3d ch-btn-3d-primary">
                                {creating ? "Creating..." : "Create Key"}
                            </button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}
