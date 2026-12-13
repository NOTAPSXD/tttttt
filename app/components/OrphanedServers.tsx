"use client";

import { useState, useCallback, useEffect } from "react";
import axios from "axios";
import { AlertTriangle, Trash2, RefreshCw, CheckCircle2 } from "lucide-react";
import { StatusBadge } from "@/app/components/ui/badge";
import { Button } from "@/app/components/ui/button";
import { Skeleton } from "@/app/components/ui/skeleton";

interface Orphan {
    id: string;
    providerServerId: string;
    providerType?: string;
    name: string;
    ip: string | null;
    user: { id: string | null; name: string; email: string };
    deletedOnProviderAt?: string | null;
}

export default function OrphanedServers() {
    const [orphans, setOrphans] = useState<Orphan[]>([]);
    const [loading, setLoading] = useState(true);
    const [removing, setRemoving] = useState(false);
    const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        setMessage(null);
        try {
            const res = await axios.get<{ orphans: Orphan[] }>("/api/admin/server/orphans");
            setOrphans(res.data.orphans || []);
        } catch (e: any) {
            setMessage({ ok: false, text: e?.response?.data?.error || "Failed to load orphaned servers" });
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const removeOrphans = async (ids: string[]) => {
        if (ids.length === 0) return;
        setRemoving(true);
        setMessage(null);
        try {
            const res = await axios.delete<{ deletedCount: number }>("/api/admin/server/orphans", {
                data: { ids },
            });
            setMessage({ ok: true, text: `${res.data.deletedCount} stale assignment(s) removed from database.` });
            await load();
        } catch (e: any) {
            setMessage({ ok: false, text: e?.response?.data?.error || "Failed to remove orphaned servers" });
        } finally {
            setRemoving(false);
        }
    };

    if (loading) {
        return (
            <div className="border border-border rounded-md overflow-hidden bg-surface">
                <div className="p-4 border-b border-border flex items-center justify-between">
                    <Skeleton className="w-48 h-4" />
                    <Skeleton className="w-20 h-7" />
                </div>
                <div className="p-4 text-xs text-muted-foreground">Scanning provider for deleted servers…</div>
            </div>
        );
    }

    return (
        <div className="border border-border rounded-md overflow-hidden bg-surface">
            <div className="px-4 py-3.5 border-b border-border flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                <div>
                    <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-status-pending" />
                        Orphaned Assignments
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                        Servers that still exist in the database but are no longer present upstream.
                    </p>
                </div>
                <div className="flex gap-2">
                    <Button
                        variant="secondary"
                        size="sm"
                        onClick={load}
                        disabled={removing}
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Rescan
                    </Button>
                    {orphans.length > 0 && (
                        <Button
                            variant="danger"
                            size="sm"
                            onClick={() => removeOrphans(orphans.map((o) => o.id))}
                            disabled={removing}
                        >
                            <Trash2 className="w-3.5 h-3.5" /> Remove All ({orphans.length})
                        </Button>
                    )}
                </div>
            </div>

            {message && (
                <div className={`mx-4 mt-3 px-3 py-2 rounded-sm text-xs font-medium flex items-center gap-2 border ${
                    message.ok
                        ? "bg-status-running-bg border-status-running/20 text-status-running"
                        : "bg-status-stopped-bg border-status-stopped/20 text-status-stopped"
                }`}>
                    {message.ok ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
                    <span>{message.text}</span>
                </div>
            )}

            <div className="p-0 overflow-x-auto">
                {orphans.length === 0 ? (
                    <div className="p-5 text-xs text-muted-foreground">
                        No orphaned assignments. Every server in the database still exists on the provider.
                    </div>
                ) : (
                    <table className="w-full text-left border-collapse">
                        <thead className="bg-surface-sunken border-b border-border text-[11px] font-medium uppercase tracking-wider text-subtle-foreground">
                            <tr>
                                <th className="px-4 py-2.5">Server</th>
                                <th className="px-4 py-2.5">Assigned To</th>
                                <th className="px-4 py-2.5">Status</th>
                                <th className="px-4 py-2.5 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {orphans.map((o) => (
                                <tr key={o.id} className="h-12 hover:bg-surface-hover transition-colors">
                                    <td className="px-4 py-2.5">
                                        <p className="text-xs font-semibold text-foreground">{o.name}</p>
                                        <p className="text-[11px] text-subtle-foreground font-mono mt-0.5">{o.providerServerId}</p>
                                    </td>
                                    <td className="px-4 py-2.5">
                                        <p className="text-xs text-foreground">{o.user?.name || "Unknown"}</p>
                                        <p className="text-[11px] text-muted-foreground mt-0.5">{o.user?.email || "—"}</p>
                                    </td>
                                    <td className="px-4 py-2.5">
                                        <StatusBadge label="Gone from provider" tone="stopped" />
                                    </td>
                                    <td className="px-4 py-2.5 text-right">
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => removeOrphans([o.id])}
                                            disabled={removing}
                                            className="text-status-stopped hover:bg-status-stopped-bg hover:text-status-stopped"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" /> Remove
                                        </Button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    );
}