"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import {
    ResponsiveContainer,
    AreaChart,
    Area,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip as RechartsTooltip,
} from "recharts";
import {
    Plus,
    Trash2,
    RotateCcw,
    HardDrive,
    Users,
    Globe,
    Shield,
    Copy,
    Check,
    ArrowDownToLine,
    ArrowUpFromLine,
    Database,
    Search,
    Pause,
    Play,
    Download,
    Camera,
    Link2,
    Unlink,
    Maximize2,
    Tag,
    Calendar,
    Activity,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/app/components/ui/card";
import { Button } from "@/app/components/ui/button";
import { Badge, StatusBadge } from "@/app/components/ui/badge";
import { Progress } from "@/app/components/ui/progress";
import { Input } from "@/app/components/ui/input";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/app/components/ui/select";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/app/components/ui/table";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/app/components/ui/dialog";
import { Skeleton } from "@/app/components/ui/skeleton";
import { EmptyState } from "@/app/components/ui/primitives";
import {
    ClientServer,
    clampPercent,
    formatBytes,
    formatGib,
} from "@/lib/clientserver";
import { cn } from "@/app/components/ui/cn";

export type DetailTab =
    | "general"
    | "monitoring"
    | "storage"
    | "networking"
    | "access"
    | "logs"
    | "settings";

export interface TelemetryPoint {
    /** Sample receipt time (epoch ms). Drives the time-proportional axis. */
    timestamp: number;
    time: string;
    /** Null = provider did not report this metric for this sample. */
    cpuPct: number | null;
    memPct: number | null;
    memUsedMb: number | null;
    /** Throughput in MiB/s (bytes/s / 1024 / 1024). Null until two samples exist. */
    netRxMiBps: number | null;
    netTxMiBps: number | null;
}

export interface NormalizedTaskItem {
    id: string;
    type: string;
    status: string;
    requestedAt: string | null;
    durationSeconds: number | null;
}

export interface DetailCapabilities {
    rebuild: boolean;
    backups: boolean;
    vnc: boolean;
    resetPassword: boolean;
}

export interface DetailTabsProps {
    activeTab: DetailTab;
    server: ClientServer;
    vfData: Record<string, any> | null;
    serverId: string;
    caps: DetailCapabilities;
    name: string;
    setName: (v: string) => void;
    hostname: string;
    setHostname: (v: string) => void;
    onSaveSettings: () => void;
    savingSettings: boolean;
    isSuspended?: boolean;
    telemetry: TelemetryPoint[];
    cpuPct: number | null;
    memPct: number | null;
    memUsedGb: number | null;
    memTotalGb: number;
    diskTotalGb: number;
    tasks: NormalizedTaskItem[];
    logsPaused: boolean;
    onToggleLogsPaused: () => void;
}

function extractApiError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const msg = (err.response?.data as { error?: string } | undefined)?.error;
        if (msg) return msg;
    }
    return fallback;
}

function CopyIpInline({ ip }: { ip: string }) {
    const [copied, setCopied] = useState(false);
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(ip);
            setCopied(true);
            toast.success("IP address copied", { description: ip });
            setTimeout(() => setCopied(false), 1500);
        } catch {
            toast.error("Could not copy IP address");
        }
    };
    return (
        <button
            type="button"
            onClick={copy}
            className="inline-flex items-center gap-2 font-mono text-[13px] tabular-nums text-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label={`Copy IP ${ip}`}
        >
            <span>{ip}</span>
            {copied ? (
                <Check className="h-3.5 w-3.5 text-status-running" aria-hidden="true" />
            ) : (
                <Copy className="h-3.5 w-3.5 text-subtle-foreground" aria-hidden="true" />
            )}
        </button>
    );
}

// ── Monitoring Tab (Dokploy 2-col AreaChart grid) ────────────

function formatTelemetryTime(value: number): string {
    return new Date(value).toLocaleTimeString("en-US", {
        hour12: false,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
    });
}

function MonitoringUnavailable({ message }: { message: string }) {
    return (
        <div className="flex h-44 w-full flex-col items-center justify-center gap-2 text-center">
            <Activity className="h-5 w-5 text-subtle-foreground" aria-hidden="true" />
            <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">{message}</p>
        </div>
    );
}

function MonitoringTab({
    telemetry,
    cpuPct,
    memPct,
    memUsedGb,
    memTotalGb,
    diskTotalGb,
    rxGb,
    txGb,
    totalGb,
    allowanceGb,
}: {
    telemetry: TelemetryPoint[];
    cpuPct: number | null;
    memPct: number | null;
    memUsedGb: number | null;
    memTotalGb: number;
    diskTotalGb: number;
    rxGb: number | null;
    txGb: number | null;
    totalGb: number | null;
    allowanceGb: number | null;
}) {
    const hasCpuData = telemetry.some((point) => point.cpuPct != null);
    const hasMemData = telemetry.some((point) => point.memPct != null);
    const hasNetData = telemetry.some((point) => point.netRxMiBps != null || point.netTxMiBps != null);
    const netPct = allowanceGb && allowanceGb > 0 && totalGb != null
        ? clampPercent((totalGb / allowanceGb) * 100)
        : null;

    return (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* CPU % */}
            <Card className="p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                    <div>
                        <p className="text-sm font-semibold text-foreground">CPU Utilization</p>
                        <p className="text-xs text-muted-foreground">
                            {cpuPct == null ? "Not reported by provider" : "Live processor load"}
                        </p>
                    </div>
                    <span className="font-mono text-lg font-semibold tabular-nums text-foreground">
                        {cpuPct == null ? "—" : `${cpuPct.toFixed(1)}%`}
                    </span>
                </div>
                {cpuPct != null ? (
                    <Progress value={cpuPct} className="mt-3 h-1.5" indicatorClassName="bg-primary" />
                ) : (
                    <div className="mt-3 h-1.5 rounded-full bg-surface-sunken" aria-hidden="true" />
                )}
                {hasCpuData ? (
                <div className="mt-4 h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={telemetry} margin={{ top: 6, right: 6, left: -24, bottom: 0 }}>
                            <defs>
                                <linearGradient id="cpuGrad" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.35} />
                                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="hsl(240 3.7% 20% / 0.35)" vertical={false} />
                            <XAxis
                                dataKey="timestamp"
                                type="number"
                                scale="time"
                                domain={["dataMin", "dataMax"]}
                                tickFormatter={(value: number) => formatTelemetryTime(value)}
                                tick={{ fontSize: 10, fill: "#71717a" }}
                                tickLine={false}
                                axisLine={false}
                                minTickGap={40}
                            />
                            <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "#71717a" }} tickLine={false} axisLine={false} />
                            <RechartsTooltip
                                labelFormatter={(value: unknown) => formatTelemetryTime(Number(value))}
                                contentStyle={{
                                    backgroundColor: "var(--bg-elevated)",
                                    borderColor: "var(--border-strong)",
                                    borderRadius: "8px",
                                    fontSize: "12px",
                                }}
                            />
                            <Area
                                type="monotone"
                                dataKey="cpuPct"
                                name="CPU %"
                                stroke="#3b82f6"
                                strokeWidth={2}
                                fill="url(#cpuGrad)"
                                isAnimationActive={false}
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                </div>
                ) : (
                    <MonitoringUnavailable message="This provider does not expose live CPU utilisation for this server." />
                )}
            </Card>

            {/* Memory */}
            <Card className="p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                    <div>
                        <p className="text-sm font-semibold text-foreground">Memory Usage</p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                            {memUsedGb == null ? "—" : memUsedGb.toFixed(2)} / {memTotalGb > 0 ? memTotalGb.toFixed(2) : "—"} GB
                            {memPct == null ? " · Not reported" : ""}
                        </p>
                    </div>
                    <span className="font-mono text-lg font-semibold tabular-nums text-foreground">
                        {memPct == null ? "—" : `${memPct.toFixed(1)}%`}
                    </span>
                </div>
                {memPct != null ? (
                    <Progress value={memPct} className="mt-3 h-1.5" indicatorClassName="bg-amber-500" />
                ) : (
                    <div className="mt-3 h-1.5 rounded-full bg-surface-sunken" aria-hidden="true" />
                )}
                {hasMemData ? (
                <div className="mt-4 h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={telemetry} margin={{ top: 6, right: 6, left: -24, bottom: 0 }}>
                            <defs>
                                <linearGradient id="memGrad" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.35} />
                                    <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="hsl(240 3.7% 20% / 0.35)" vertical={false} />
                            <XAxis
                                dataKey="timestamp"
                                type="number"
                                scale="time"
                                domain={["dataMin", "dataMax"]}
                                tickFormatter={(value: number) => formatTelemetryTime(value)}
                                tick={{ fontSize: 10, fill: "#71717a" }}
                                tickLine={false}
                                axisLine={false}
                                minTickGap={40}
                            />
                            <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "#71717a" }} tickLine={false} axisLine={false} />
                            <RechartsTooltip
                                labelFormatter={(value: unknown) => formatTelemetryTime(Number(value))}
                                contentStyle={{
                                    backgroundColor: "var(--bg-elevated)",
                                    borderColor: "var(--border-strong)",
                                    borderRadius: "8px",
                                    fontSize: "12px",
                                }}
                            />
                            <Area
                                type="monotone"
                                dataKey="memPct"
                                name="Memory %"
                                stroke="#f59e0b"
                                strokeWidth={2}
                                fill="url(#memGrad)"
                                isAnimationActive={false}
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                </div>
                ) : (
                    <MonitoringUnavailable message="This provider does not expose live memory utilisation for this server." />
                )}
            </Card>

            {/* Network I/O */}
            <Card className="p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                    <div>
                        <p className="text-sm font-semibold text-foreground">Network I/O</p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                            {rxGb == null && txGb == null
                                ? "Transfer total not reported"
                                : <>In {rxGb == null ? "—" : formatGib(rxGb)} · Out {txGb == null ? "—" : formatGib(txGb)}</>}
                        </p>
                    </div>
                    <span className="font-mono text-xs font-medium tabular-nums text-muted-foreground">
                        {totalGb == null
                            ? allowanceGb
                                ? `— / ${formatGib(allowanceGb, 0)}`
                                : "—"
                            : allowanceGb
                              ? `${formatGib(totalGb)} / ${formatGib(allowanceGb, 0)}`
                              : formatGib(totalGb)}
                    </span>
                </div>
                {netPct != null ? (
                    <Progress value={netPct} className="mt-3 h-1.5" indicatorClassName="bg-emerald-500" />
                ) : (
                    <p className="mt-3 text-xs text-muted-foreground">
                        {allowanceGb && allowanceGb > 0
                            ? "Usage limit not reported for this sample."
                            : "No bandwidth limit reported — showing totals only."}
                    </p>
                )}
                <div className="mt-2 flex items-center gap-4 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" /> Inbound (MiB/s)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-indigo-500" aria-hidden="true" /> Outbound (MiB/s)
                    </span>
                </div>
                {hasNetData ? (
                <div className="mt-4 h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={telemetry} margin={{ top: 6, right: 6, left: -24, bottom: 0 }}>
                            <defs>
                                <linearGradient id="netRxGrad" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                                </linearGradient>
                                <linearGradient id="netTxGrad" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="hsl(240 3.7% 20% / 0.35)" vertical={false} />
                            <XAxis
                                dataKey="timestamp"
                                type="number"
                                scale="time"
                                domain={["dataMin", "dataMax"]}
                                tickFormatter={(value: number) => formatTelemetryTime(value)}
                                tick={{ fontSize: 10, fill: "#71717a" }}
                                tickLine={false}
                                axisLine={false}
                                minTickGap={40}
                            />
                            <YAxis domain={[0, "auto"]} tick={{ fontSize: 10, fill: "#71717a" }} tickLine={false} axisLine={false} />
                            <RechartsTooltip
                                labelFormatter={(value: unknown) => formatTelemetryTime(Number(value))}
                                contentStyle={{
                                    backgroundColor: "var(--bg-elevated)",
                                    borderColor: "var(--border-strong)",
                                    borderRadius: "8px",
                                    fontSize: "12px",
                                }}
                            />
                            <Area
                                type="monotone"
                                dataKey="netRxMiBps"
                                connectNulls={false}
                                name="Inbound (MiB/s)"
                                stroke="#10b981"
                                strokeWidth={2}
                                fill="url(#netRxGrad)"
                                isAnimationActive={false}
                            />
                            <Area
                                type="monotone"
                                dataKey="netTxMiBps"
                                connectNulls={false}
                                name="Outbound (MiB/s)"
                                stroke="#6366f1"
                                strokeWidth={2}
                                fill="url(#netTxGrad)"
                                isAnimationActive={false}
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                </div>
                ) : (
                    <MonitoringUnavailable message="Throughput needs two samples and a reported traffic counter. Cumulative totals above are separate from live rate." />
                )}
            </Card>

            {/* Disk I/O — no provider adapter currently reports live disk throughput. */}
            <Card className="p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                    <div>
                        <p className="text-sm font-semibold text-foreground">Disk I/O</p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                            {diskTotalGb > 0 ? `${diskTotalGb} GB allocated` : "Storage capacity not reported"}
                        </p>
                    </div>
                    <span className="font-mono text-xs font-medium tabular-nums text-muted-foreground">
                        Not reported
                    </span>
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                    Live read/write throughput is not exposed by this provider.
                </p>
                <MonitoringUnavailable message="Disk throughput isn't reported for this server. Allocated capacity is shown above; it is not a usage measurement." />
            </Card>
        </div>
    );
}

// ── Storage Tab (Backups + Volumes + Snapshots) ──────────────

interface VolumeItem {
    id: string;
    name: string;
    sizeGb: number;
    type: "root" | "data";
    status: "available" | "attached";
    mountPoint: string | null;
    createdAt?: string;
}

interface SnapshotItem {
    id: string;
    name: string;
    description: string;
    sizeGb: number;
    status: string;
    createdAt: string;
}

interface BackupItem {
    id: string;
    name: string;
    size: string;
    createdAt: string;
    status: string;
}

function StorageTab({
    serverId,
    caps,
    isSuspended,
}: {
    serverId: string;
    caps: DetailCapabilities;
    isSuspended?: boolean;
}) {
    // Volumes state
    const [volumes, setVolumes] = useState<VolumeItem[]>([]);
    const [loadingVolumes, setLoadingVolumes] = useState(true);
    const [volAction, setVolAction] = useState<string | null>(null);
    const [newVolName, setNewVolName] = useState("");
    const [newVolSize, setNewVolSize] = useState("20");
    const [newVolMount, setNewVolMount] = useState("/mnt/data");
    const [resizeTarget, setResizeTarget] = useState<VolumeItem | null>(null);
    const [resizeSize, setResizeSize] = useState("");

    // Snapshots state
    const [snapshots, setSnapshots] = useState<SnapshotItem[]>([]);
    const [loadingSnapshots, setLoadingSnapshots] = useState(true);
    const [snapAction, setSnapAction] = useState<string | null>(null);
    const [newSnapName, setNewSnapName] = useState("");
    const [newSnapDesc, setNewSnapDesc] = useState("");

    // Backups state
    const [backups, setBackups] = useState<BackupItem[]>([]);
    const [loadingBackups, setLoadingBackups] = useState(caps.backups);
    const [backupAction, setBackupAction] = useState<string | null>(null);

    const loadVolumes = useCallback(async () => {
        setLoadingVolumes(true);
        try {
            const res = await axios.get<VolumeItem[]>(`/api/vps/${serverId}/volumes`);
            setVolumes(res.data);
        } catch {
            toast.error("Could not load volumes");
        } finally {
            setLoadingVolumes(false);
        }
    }, [serverId]);

    const loadSnapshots = useCallback(async () => {
        setLoadingSnapshots(true);
        try {
            const res = await axios.get<SnapshotItem[]>(`/api/vps/${serverId}/snapshots`);
            setSnapshots(res.data);
        } catch {
            toast.error("Could not load snapshots");
        } finally {
            setLoadingSnapshots(false);
        }
    }, [serverId]);

    const loadBackups = useCallback(async () => {
        if (!caps.backups) return;
        setLoadingBackups(true);
        try {
            const res = await axios.get<BackupItem[]>(`/api/vps/${serverId}/backups`);
            setBackups(res.data);
        } catch {
            toast.error("Could not load backups");
        } finally {
            setLoadingBackups(false);
        }
    }, [serverId, caps.backups]);

    useEffect(() => {
        loadVolumes();
        loadSnapshots();
        loadBackups();
    }, [loadVolumes, loadSnapshots, loadBackups]);

    const handleCreateVolume = async (e: React.FormEvent) => {
        e.preventDefault();
        const sizeGb = parseInt(newVolSize, 10);
        if (!newVolName.trim() || Number.isNaN(sizeGb) || sizeGb < 1) {
            toast.error("Enter a valid volume name and size (GB)");
            return;
        }
        setVolAction("create");
        try {
            const res = await axios.post<VolumeItem>(`/api/vps/${serverId}/volumes`, {
                name: newVolName.trim(),
                sizeGb,
                type: "data",
                mountPoint: newVolMount.trim() || undefined,
            });
            setVolumes((prev) => [res.data, ...prev]);
            setNewVolName("");
            toast.success("Volume created");
        } catch (err) {
            toast.error(extractApiError(err, "Could not create volume"));
        } finally {
            setVolAction(null);
        }
    };

    const handleToggleAttach = async (vol: VolumeItem) => {
        const nextStatus = vol.status === "attached" ? "available" : "attached";
        setVolAction(`attach-${vol.id}`);
        try {
            const res = await axios.patch<VolumeItem>(`/api/vps/${serverId}/volumes`, {
                volumeId: vol.id,
                status: nextStatus,
            });
            setVolumes((prev) => prev.map((v) => (v.id === vol.id ? res.data : v)));
            toast.success(nextStatus === "attached" ? "Volume attached" : "Volume detached");
        } catch (err) {
            toast.error(extractApiError(err, "Could not update volume attachment"));
        } finally {
            setVolAction(null);
        }
    };

    const handleResizeVolume = async () => {
        if (!resizeTarget) return;
        const sizeGb = parseInt(resizeSize, 10);
        if (Number.isNaN(sizeGb) || sizeGb < resizeTarget.sizeGb) {
            toast.error(`New size must be at least ${resizeTarget.sizeGb} GB`);
            return;
        }
        setVolAction(`resize-${resizeTarget.id}`);
        try {
            const res = await axios.patch<VolumeItem>(`/api/vps/${serverId}/volumes`, {
                volumeId: resizeTarget.id,
                sizeGb,
            });
            setVolumes((prev) => prev.map((v) => (v.id === resizeTarget.id ? res.data : v)));
            toast.success("Volume resized");
            setResizeTarget(null);
        } catch (err) {
            toast.error(extractApiError(err, "Could not resize volume"));
        } finally {
            setVolAction(null);
        }
    };

    const handleDeleteVolume = async (volId: string) => {
        setVolAction(`del-${volId}`);
        try {
            await axios.delete(`/api/vps/${serverId}/volumes`, { params: { volumeId: volId } });
            setVolumes((prev) => prev.filter((v) => v.id !== volId));
            toast.success("Volume deleted");
        } catch (err) {
            toast.error(extractApiError(err, "Could not delete volume"));
        } finally {
            setVolAction(null);
        }
    };

    const handleCreateSnapshot = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newSnapName.trim()) {
            toast.error("Snapshot name is required");
            return;
        }
        setSnapAction("create");
        try {
            const res = await axios.post<SnapshotItem>(`/api/vps/${serverId}/snapshots`, {
                name: newSnapName.trim(),
                description: newSnapDesc.trim() || undefined,
            });
            setSnapshots((prev) => [res.data, ...prev]);
            setNewSnapName("");
            setNewSnapDesc("");
            toast.success("Snapshot created");
        } catch (err) {
            toast.error(extractApiError(err, "Could not create snapshot"));
        } finally {
            setSnapAction(null);
        }
    };

    const handleRevertSnapshot = async (snap: SnapshotItem) => {
        setSnapAction(`rev-${snap.id}`);
        try {
            await axios.patch(`/api/vps/${serverId}/snapshots`, {
                snapshotId: snap.id,
                action: "revert",
            });
            toast.success(`Reverted to snapshot "${snap.name}"`);
        } catch (err) {
            toast.error(extractApiError(err, "Could not revert snapshot"));
        } finally {
            setSnapAction(null);
        }
    };

    const handleDeleteSnapshot = async (snapId: string) => {
        setSnapAction(`del-${snapId}`);
        try {
            await axios.delete(`/api/vps/${serverId}/snapshots`, { params: { snapshotId: snapId } });
            setSnapshots((prev) => prev.filter((s) => s.id !== snapId));
            toast.success("Snapshot deleted");
        } catch (err) {
            toast.error(extractApiError(err, "Could not delete snapshot"));
        } finally {
            setSnapAction(null);
        }
    };

    const createBackup = async () => {
        setBackupAction("create");
        try {
            const res = await axios.post(`/api/vps/${serverId}/backups`);
            toast.success("Backup creation initiated", { description: (res.data as any)?.message });
            loadBackups();
        } catch {
            toast.error("Could not create backup");
        } finally {
            setBackupAction(null);
        }
    };

    const restoreBackup = async (id: string) => {
        setBackupAction(id);
        try {
            await axios.post(`/api/vps/${serverId}/backups/${id}/restore`);
            toast.success("Backup restore initiated");
        } catch {
            toast.error("Could not restore backup");
        } finally {
            setBackupAction(null);
        }
    };

    const removeBackup = async (id: string) => {
        setBackupAction(`del-${id}`);
        try {
            await axios.delete(`/api/vps/${serverId}/backups/${id}`);
            setBackups((prev) => prev.filter((b) => b.id !== id));
            toast.success("Backup deleted");
        } catch {
            toast.error("Could not delete backup");
        } finally {
            setBackupAction(null);
        }
    };

    return (
        <div className="space-y-6">
            {/* Volumes */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <HardDrive className="h-4 w-4 text-primary" />
                        Block Volumes
                    </CardTitle>
                    <CardDescription>Create, attach, detach, or expand block storage volumes</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <form onSubmit={handleCreateVolume} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                        <Input
                            value={newVolName}
                            onChange={(e) => setNewVolName(e.target.value)}
                            placeholder="Volume name (e.g. data-01)"
                            disabled={isSuspended}
                        />
                        <Input
                            type="number"
                            min={1}
                            max={16384}
                            value={newVolSize}
                            onChange={(e) => setNewVolSize(e.target.value)}
                            placeholder="Size (GB)"
                            disabled={isSuspended}
                        />
                        <Input
                            value={newVolMount}
                            onChange={(e) => setNewVolMount(e.target.value)}
                            placeholder="/mnt/data"
                            disabled={isSuspended}
                        />
                        <Button type="submit" variant="primary" loading={volAction === "create"} disabled={isSuspended}>
                            <Plus className="h-3.5 w-3.5" /> Add Volume
                        </Button>
                    </form>

                    {loadingVolumes ? (
                        <Skeleton className="h-20 w-full" />
                    ) : volumes.length === 0 ? (
                        <EmptyState
                            icon={<HardDrive className="h-5 w-5" />}
                            title="No block volumes"
                            description="Attach additional block storage volumes to expand disk capacity."
                        />
                    ) : (
                        <div className="divide-y divide-border rounded-lg border border-border bg-surface-sunken">
                            {volumes.map((vol) => (
                                <div key={vol.id} className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2">
                                            <span className="truncate text-sm font-medium text-foreground">{vol.name}</span>
                                            <Badge variant={vol.type === "root" ? "primary" : "default"}>
                                                {vol.type}
                                            </Badge>
                                            <StatusBadge
                                                label={vol.status}
                                                tone={vol.status === "attached" ? "running" : "muted"}
                                            />
                                        </div>
                                        <p className="mt-0.5 font-mono text-xs tabular-nums text-muted-foreground">
                                            {vol.sizeGb} GB {vol.mountPoint ? `· ${vol.mountPoint}` : ""}
                                        </p>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Button
                                            size="sm"
                                            variant="secondary"
                                            disabled={isSuspended || vol.type === "root" || volAction === `attach-${vol.id}`}
                                            loading={volAction === `attach-${vol.id}`}
                                            onClick={() => handleToggleAttach(vol)}
                                        >
                                            {vol.status === "attached" ? (
                                                <>
                                                    <Unlink className="h-3.5 w-3.5" /> Detach
                                                </>
                                            ) : (
                                                <>
                                                    <Link2 className="h-3.5 w-3.5" /> Attach
                                                </>
                                            )}
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="secondary"
                                            disabled={isSuspended}
                                            onClick={() => {
                                                setResizeTarget(vol);
                                                setResizeSize(String(vol.sizeGb + 10));
                                            }}
                                        >
                                            <Maximize2 className="h-3.5 w-3.5" /> Resize
                                        </Button>
                                        {vol.type !== "root" && (
                                            <Button
                                                size="sm"
                                                variant="ghost"
                                                className="text-status-stopped hover:text-status-stopped"
                                                disabled={isSuspended || volAction === `del-${vol.id}`}
                                                loading={volAction === `del-${vol.id}`}
                                                onClick={() => handleDeleteVolume(vol.id)}
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Snapshots */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Camera className="h-4 w-4 text-primary" />
                        Snapshots
                    </CardTitle>
                    <CardDescription>Point-in-time VM snapshots with instant revert</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <form onSubmit={handleCreateSnapshot} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <Input
                            value={newSnapName}
                            onChange={(e) => setNewSnapName(e.target.value)}
                            placeholder="Snapshot name (e.g. pre-upgrade)"
                            disabled={isSuspended}
                        />
                        <Input
                            value={newSnapDesc}
                            onChange={(e) => setNewSnapDesc(e.target.value)}
                            placeholder="Description (optional)"
                            disabled={isSuspended}
                        />
                        <Button type="submit" variant="primary" loading={snapAction === "create"} disabled={isSuspended}>
                            <Plus className="h-3.5 w-3.5" /> Take Snapshot
                        </Button>
                    </form>

                    {loadingSnapshots ? (
                        <Skeleton className="h-20 w-full" />
                    ) : snapshots.length === 0 ? (
                        <EmptyState
                            icon={<Camera className="h-5 w-5" />}
                            title="No snapshots yet"
                            description="Capture a point-in-time snapshot before major system updates."
                        />
                    ) : (
                        <div className="divide-y divide-border rounded-lg border border-border bg-surface-sunken">
                            {snapshots.map((snap) => (
                                <div key={snap.id} className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2">
                                            <span className="truncate text-sm font-medium text-foreground">{snap.name}</span>
                                            <StatusBadge label={snap.status} tone={snap.status === "ready" ? "running" : "pending"} />
                                        </div>
                                        <p className="mt-0.5 text-xs text-muted-foreground">
                                            {snap.description ? `${snap.description} · ` : ""}
                                            <span className="font-mono tabular-nums">
                                                {snap.sizeGb > 0 ? `${snap.sizeGb} GB · ` : ""}
                                                {new Date(snap.createdAt).toLocaleString()}
                                            </span>
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Button
                                            size="sm"
                                            variant="secondary"
                                            disabled={isSuspended || snapAction === `rev-${snap.id}`}
                                            loading={snapAction === `rev-${snap.id}`}
                                            onClick={() => handleRevertSnapshot(snap)}
                                        >
                                            <RotateCcw className="h-3.5 w-3.5" /> Revert
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            className="text-status-stopped hover:text-status-stopped"
                                            disabled={isSuspended || snapAction === `del-${snap.id}`}
                                            loading={snapAction === `del-${snap.id}`}
                                            onClick={() => handleDeleteSnapshot(snap.id)}
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </Button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Existing Backups (capability-gated) */}
            {caps.backups && (
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between gap-3">
                        <div>
                            <CardTitle>Scheduled &amp; Manual Backups</CardTitle>
                            <CardDescription>{backups.length} backup(s) available</CardDescription>
                        </div>
                        <Button size="sm" variant="primary" loading={backupAction === "create"} onClick={createBackup} disabled={isSuspended}>
                            <Plus className="h-3.5 w-3.5" /> Create Backup
                        </Button>
                    </CardHeader>
                    <CardContent>
                        {loadingBackups ? (
                            <Skeleton className="h-16 w-full" />
                        ) : backups.length === 0 ? (
                            <EmptyState
                                icon={<HardDrive className="h-5 w-5" />}
                                title="No backups yet"
                                description="Create your first backup to protect your instance data."
                            />
                        ) : (
                            <div className="divide-y divide-border rounded-lg border border-border bg-surface-sunken">
                                {backups.map((b) => (
                                    <div key={b.id} className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                                        <div className="min-w-0">
                                            <p className="truncate text-sm font-medium text-foreground">{b.name}</p>
                                            <p className="mt-0.5 font-mono text-xs tabular-nums text-muted-foreground">
                                                {b.size} · {new Date(b.createdAt).toLocaleString()}
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <StatusBadge label={b.status} tone={b.status === "completed" ? "running" : "pending"} />
                                            <Button size="sm" variant="secondary" loading={backupAction === b.id} onClick={() => restoreBackup(b.id)} disabled={isSuspended}>
                                                <RotateCcw className="h-3.5 w-3.5" /> Restore
                                            </Button>
                                            <Button
                                                size="sm"
                                                variant="ghost"
                                                className="text-status-stopped hover:text-status-stopped"
                                                loading={backupAction === `del-${b.id}`}
                                                onClick={() => removeBackup(b.id)}
                                                disabled={isSuspended}
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </Button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>
            )}

            {/* Resize Volume Dialog */}
            <Dialog open={Boolean(resizeTarget)} onOpenChange={(open) => !open && setResizeTarget(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Resize Volume</DialogTitle>
                        <DialogDescription>
                            Expand {resizeTarget?.name}. Volumes can only be grown, not shrunk.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="py-2">
                        <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                            New Size (GB) — current {resizeTarget?.sizeGb} GB
                        </label>
                        <Input
                            type="number"
                            min={resizeTarget?.sizeGb || 1}
                            max={16384}
                            value={resizeSize}
                            onChange={(e) => setResizeSize(e.target.value)}
                        />
                    </div>
                    <DialogFooter>
                        <Button variant="secondary" onClick={() => setResizeTarget(null)}>
                            Cancel
                        </Button>
                        <Button
                            variant="primary"
                            loading={Boolean(resizeTarget && volAction === `resize-${resizeTarget.id}`)}
                            onClick={handleResizeVolume}
                        >
                            Confirm Resize
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}

// ── Networking Tab (IPs + Traffic + Firewall Rules) ──────────

interface FirewallRuleItem {
    id: string;
    direction: "ingress" | "egress";
    protocol: "tcp" | "udp" | "icmp" | "all";
    portRange: string;
    cidr: string;
    action: "allow" | "deny";
    description: string;
}

function NetworkingTab({
    serverId,
    vfData,
    ip,
    ipv6,
    rxGb,
    txGb,
    totalGb,
    allowanceGb,
    isSuspended,
}: {
    serverId: string;
    vfData: Record<string, any> | null;
    ip: string | null;
    ipv6: string | null;
    rxGb: number | null;
    txGb: number | null;
    totalGb: number | null;
    allowanceGb: number | null;
    isSuspended?: boolean;
}) {
    const [rules, setRules] = useState<FirewallRuleItem[]>([]);
    const [loadingRules, setLoadingRules] = useState(true);
    const [fwAction, setFwAction] = useState<string | null>(null);
    const [direction, setDirection] = useState<"ingress" | "egress">("ingress");
    const [protocol, setProtocol] = useState<"tcp" | "udp" | "icmp" | "all">("tcp");
    const [portRange, setPortRange] = useState("443");
    const [cidr, setCidr] = useState("0.0.0.0/0");
    const [action, setAction] = useState<"allow" | "deny">("allow");
    const [description, setDescription] = useState("");

    const loadRules = useCallback(async () => {
        setLoadingRules(true);
        try {
            const res = await axios.get<FirewallRuleItem[]>(`/api/vps/${serverId}/firewall`);
            setRules(res.data);
        } catch {
            toast.error("Could not load firewall rules");
        } finally {
            setLoadingRules(false);
        }
    }, [serverId]);

    useEffect(() => {
        loadRules();
    }, [loadRules]);

    const handleAddRule = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!portRange.trim() || !cidr.trim()) {
            toast.error("Port range and CIDR are required");
            return;
        }
        setFwAction("add");
        try {
            const res = await axios.post<FirewallRuleItem>(`/api/vps/${serverId}/firewall`, {
                direction,
                protocol,
                portRange: portRange.trim(),
                cidr: cidr.trim(),
                action,
                description: description.trim() || undefined,
            });
            setRules((prev) => [res.data, ...prev]);
            setDescription("");
            toast.success("Firewall rule added");
        } catch (err) {
            toast.error(extractApiError(err, "Could not add firewall rule"));
        } finally {
            setFwAction(null);
        }
    };

    const handleDeleteRule = async (ruleId: string) => {
        setFwAction(`del-${ruleId}`);
        try {
            await axios.delete(`/api/vps/${serverId}/firewall`, { params: { ruleId } });
            setRules((prev) => prev.filter((r) => r.id !== ruleId));
            toast.success("Firewall rule deleted");
        } catch (err) {
            toast.error(extractApiError(err, "Could not delete firewall rule"));
        } finally {
            setFwAction(null);
        }
    };

    const secondaryIps: string[] = (vfData?.network?.primary?.ipv4 ?? [])
        .slice(1)
        .map((n: any) => String(n?.address || ""))
        .filter(Boolean);

    const usedBytes = totalGb == null ? null : totalGb * 1024 * 1024 * 1024;
    const allowBytes = allowanceGb != null ? allowanceGb * 1024 * 1024 * 1024 : null;
    const freeBytes = allowBytes != null && usedBytes != null ? Math.max(0, allowBytes - usedBytes) : null;
    const percentUsed = allowanceGb != null && allowanceGb > 0 && totalGb != null
        ? clampPercent((totalGb / allowanceGb) * 100)
        : null;

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {/* IP Addresses */}
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Globe className="h-4 w-4 text-primary" />
                            IP Addresses
                        </CardTitle>
                        <CardDescription>Primary and secondary addresses attached to this server</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2.5">
                        <div className="flex items-center justify-between rounded-md border border-border bg-surface-sunken px-3 py-2.5">
                            {ip ? <CopyIpInline ip={ip} /> : <span className="font-mono text-xs text-subtle-foreground">—</span>}
                            <Badge variant="primary">Primary IPv4</Badge>
                        </div>
                        {ipv6 && (
                            <div className="flex items-center justify-between rounded-md border border-border bg-surface-sunken px-3 py-2.5">
                                <CopyIpInline ip={ipv6} />
                                <Badge variant="default">IPv6</Badge>
                            </div>
                        )}
                        {secondaryIps.map((secIp) => (
                            <div key={secIp} className="flex items-center justify-between rounded-md border border-border bg-surface-sunken px-3 py-2.5">
                                <CopyIpInline ip={secIp} />
                                <Badge variant="default">Secondary</Badge>
                            </div>
                        ))}
                    </CardContent>
                </Card>

                {/* Traffic Summary */}
                <Card>
                    <CardHeader>
                        <CardTitle>Traffic Allowance</CardTitle>
                        <CardDescription>Current billing cycle bandwidth usage</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <div className="grid grid-cols-3 gap-2">
                            <div className="rounded-md border border-border bg-surface-sunken p-3">
                                <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                                    <ArrowDownToLine className="h-3 w-3 text-primary" /> Inbound
                                </p>
                                <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-foreground">
                                    {rxGb == null ? "—" : formatGib(rxGb)}
                                </p>
                            </div>
                            <div className="rounded-md border border-border bg-surface-sunken p-3">
                                <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                                    <ArrowUpFromLine className="h-3 w-3 text-status-running" /> Outbound
                                </p>
                                <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-foreground">
                                    {txGb == null ? "—" : formatGib(txGb)}
                                </p>
                            </div>
                            <div className="rounded-md border border-border bg-surface-sunken p-3">
                                <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                                    <Database className="h-3 w-3 text-muted-foreground" /> Total
                                </p>
                                <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-foreground">
                                    {totalGb == null ? "—" : formatGib(totalGb)}
                                </p>
                            </div>
                        </div>

                        {allowanceGb != null && percentUsed != null && totalGb != null ? (
                            <div className="pt-1">
                                <div className="mb-1.5 flex items-center justify-between text-xs">
                                    <span className="text-muted-foreground">
                                        {formatGib(totalGb)} of {formatGib(allowanceGb)} used
                                    </span>
                                    <span className="font-mono font-semibold tabular-nums text-foreground">
                                        {percentUsed.toFixed(1)}%
                                    </span>
                                </div>
                                <Progress
                                    value={percentUsed}
                                    className="h-1.5"
                                    indicatorClassName={percentUsed >= 90 ? "bg-status-stopped" : "bg-primary"}
                                />
                                {freeBytes != null && (
                                    <p className="mt-1.5 text-[11px] text-muted-foreground">
                                        {formatBytes(freeBytes)} remaining
                                    </p>
                                )}
                            </div>
                        ) : allowanceGb != null ? (
                            <p className="text-xs text-muted-foreground">Allowance is {formatGib(allowanceGb)}, but current usage was not reported.</p>
                        ) : (
                            <p className="text-xs text-muted-foreground">No bandwidth limit reported for this server.</p>
                        )}
                    </CardContent>
                </Card>
            </div>

            {/* Firewall Rules */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Shield className="h-4 w-4 text-primary" />
                        Firewall Rules
                    </CardTitle>
                    <CardDescription>Control ingress and egress traffic rules for this server</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <form onSubmit={handleAddRule} className="grid grid-cols-1 gap-2 sm:grid-cols-6">
                        <Select value={direction} onValueChange={(v) => setDirection(v as "ingress" | "egress")}>
                            <SelectTrigger className="w-full">
                                <SelectValue placeholder="Direction" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="ingress">Ingress</SelectItem>
                                <SelectItem value="egress">Egress</SelectItem>
                            </SelectContent>
                        </Select>

                        <Select value={protocol} onValueChange={(v) => setProtocol(v as "tcp" | "udp" | "icmp" | "all")}>
                            <SelectTrigger className="w-full">
                                <SelectValue placeholder="Protocol" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="tcp">TCP</SelectItem>
                                <SelectItem value="udp">UDP</SelectItem>
                                <SelectItem value="icmp">ICMP</SelectItem>
                                <SelectItem value="all">ALL</SelectItem>
                            </SelectContent>
                        </Select>

                        <Input
                            value={portRange}
                            onChange={(e) => setPortRange(e.target.value)}
                            placeholder="Port (e.g. 443 or 8000-8080)"
                            disabled={isSuspended}
                        />
                        <Input
                            value={cidr}
                            onChange={(e) => setCidr(e.target.value)}
                            placeholder="CIDR (0.0.0.0/0)"
                            disabled={isSuspended}
                        />

                        <Select value={action} onValueChange={(v) => setAction(v as "allow" | "deny")}>
                            <SelectTrigger className="w-full">
                                <SelectValue placeholder="Action" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="allow">Allow</SelectItem>
                                <SelectItem value="deny">Deny</SelectItem>
                            </SelectContent>
                        </Select>

                        <Button type="submit" variant="primary" loading={fwAction === "add"} disabled={isSuspended}>
                            <Plus className="h-3.5 w-3.5" /> Add Rule
                        </Button>
                    </form>

                    <Input
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Optional rule description (e.g. HTTPS public traffic)"
                        disabled={isSuspended}
                    />

                    {loadingRules ? (
                        <Skeleton className="h-24 w-full" />
                    ) : rules.length === 0 ? (
                        <EmptyState
                            icon={<Shield className="h-5 w-5" />}
                            title="No firewall rules configured"
                            description="Add ingress or egress rules above to restrict network ports."
                        />
                    ) : (
                        <div className="overflow-hidden rounded-lg border border-border bg-surface-sunken">
                            <Table>
                                <TableHeader>
                                    <TableRow className="hover:bg-transparent">
                                        <TableHead>Direction</TableHead>
                                        <TableHead>Protocol</TableHead>
                                        <TableHead>Ports</TableHead>
                                        <TableHead>CIDR</TableHead>
                                        <TableHead>Action</TableHead>
                                        <TableHead>Description</TableHead>
                                        <TableHead className="text-right">Remove</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {rules.map((r) => (
                                        <TableRow key={r.id}>
                                            <TableCell className="uppercase text-xs font-medium">{r.direction}</TableCell>
                                            <TableCell className="font-mono text-xs uppercase">{r.protocol}</TableCell>
                                            <TableCell className="font-mono text-xs tabular-nums">{r.portRange}</TableCell>
                                            <TableCell className="font-mono text-xs tabular-nums">{r.cidr}</TableCell>
                                            <TableCell>
                                                <StatusBadge
                                                    label={r.action}
                                                    tone={r.action === "allow" ? "running" : "stopped"}
                                                />
                                            </TableCell>
                                            <TableCell className="text-xs text-muted-foreground">
                                                {r.description || "—"}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    className="text-status-stopped hover:text-status-stopped"
                                                    loading={fwAction === `del-${r.id}`}
                                                    disabled={isSuspended}
                                                    onClick={() => handleDeleteRule(r.id)}
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}

// ── Access & Sharing Tab ─────────────────────────────────────

interface ShareItem {
    id: string;
    inviteeEmail: string;
    inviteeName: string | null;
    role: "viewer" | "operator";
    status: string;
    createdAt?: string;
}

function AccessTab({ serverId, isSuspended }: { serverId: string; isSuspended?: boolean }) {
    const [shares, setShares] = useState<ShareItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [action, setAction] = useState<string | null>(null);
    const [email, setEmail] = useState("");
    const [role, setRole] = useState<"viewer" | "operator">("viewer");

    const loadShares = useCallback(async () => {
        setLoading(true);
        try {
            const res = await axios.get<ShareItem[]>(`/api/vps/${serverId}/shares`);
            setShares(res.data);
        } catch {
            toast.error("Could not load server shares");
        } finally {
            setLoading(false);
        }
    }, [serverId]);

    useEffect(() => {
        loadShares();
    }, [loadShares]);

    const handleInvite = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!email.trim()) {
            toast.error("Email address is required");
            return;
        }
        setAction("invite");
        try {
            const res = await axios.post<ShareItem>(`/api/vps/${serverId}/shares`, {
                email: email.trim().toLowerCase(),
                role,
            });
            setShares((prev) => {
                const without = prev.filter((s) => s.id !== res.data.id);
                return [res.data, ...without];
            });
            setEmail("");
            toast.success("Access granted", { description: `${res.data.inviteeEmail} (${role})` });
        } catch (err) {
            toast.error(extractApiError(err, "Could not invite user"));
        } finally {
            setAction(null);
        }
    };

    const handleRemove = async (shareId: string) => {
        setAction(`del-${shareId}`);
        try {
            await axios.delete(`/api/vps/${serverId}/shares`, { params: { shareId } });
            setShares((prev) => prev.filter((s) => s.id !== shareId));
            toast.success("Access revoked");
        } catch (err) {
            toast.error(extractApiError(err, "Could not remove access"));
        } finally {
            setAction(null);
        }
    };

    return (
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-primary" />
                    Access &amp; Sharing
                </CardTitle>
                <CardDescription>
                    Invite collaborators by email with Viewer (read-only) or Operator (power &amp; console) permissions
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <form onSubmit={handleInvite} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                    <Input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="collaborator@example.com"
                        className="sm:col-span-2"
                        disabled={isSuspended}
                    />
                    <Select value={role} onValueChange={(v) => setRole(v as "viewer" | "operator")}>
                        <SelectTrigger className="w-full">
                            <SelectValue placeholder="Role" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="viewer">Viewer</SelectItem>
                            <SelectItem value="operator">Operator</SelectItem>
                        </SelectContent>
                    </Select>
                    <Button type="submit" variant="primary" loading={action === "invite"} disabled={isSuspended}>
                        <Plus className="h-3.5 w-3.5" /> Invite User
                    </Button>
                </form>

                {loading ? (
                    <Skeleton className="h-20 w-full" />
                ) : shares.length === 0 ? (
                    <EmptyState
                        icon={<Users className="h-5 w-5" />}
                        title="No shared users"
                        description="Invite team members above to grant delegated access to this server."
                    />
                ) : (
                    <div className="divide-y divide-border rounded-lg border border-border bg-surface-sunken">
                        {shares.map((s) => (
                            <div key={s.id} className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                                <div className="min-w-0">
                                    <p className="truncate text-sm font-medium text-foreground">
                                        {s.inviteeName || s.inviteeEmail}
                                    </p>
                                    <p className="truncate text-xs text-muted-foreground">{s.inviteeEmail}</p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <Badge variant={s.role === "operator" ? "primary" : "default"}>
                                        {s.role}
                                    </Badge>
                                    <Button
                                        size="sm"
                                        variant="ghost"
                                        className="text-status-stopped hover:text-status-stopped"
                                        loading={action === `del-${s.id}`}
                                        onClick={() => handleRemove(s.id)}
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

// ── Logs Tab (Filterable Task / Event Viewer) ────────────────

function LogsTab({
    serverId,
    tasks,
    paused,
    onTogglePaused,
}: {
    serverId: string;
    tasks: NormalizedTaskItem[];
    paused: boolean;
    onTogglePaused: () => void;
}) {
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState<string>("all");

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        return tasks.filter((t) => {
            const matchesSearch =
                !q || t.type.toLowerCase().includes(q) || t.id.toLowerCase().includes(q);
            const normStatus = t.status.toLowerCase();
            const matchesStatus =
                statusFilter === "all" ||
                (statusFilter === "complete" && (normStatus === "complete" || normStatus === "completed" || normStatus === "success")) ||
                (statusFilter === "pending" && (normStatus === "pending" || normStatus === "running" || normStatus === "queued")) ||
                (statusFilter === "failed" && (normStatus === "failed" || normStatus === "error"));
            return matchesSearch && matchesStatus;
        });
    }, [tasks, search, statusFilter]);

    const handleDownload = () => {
        const lines = filtered.map((t) =>
            `[${t.requestedAt || "unknown"}] [${t.status.toUpperCase()}] ${t.type}${t.durationSeconds != null ? ` (${t.durationSeconds}s)` : ""}`
        );
        const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `server-${serverId}-logs.log`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success("Logs exported");
    };

    return (
        <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <CardTitle className="flex items-center gap-2">
                        <Activity className="h-4 w-4 text-primary" />
                        Task &amp; Event Logs
                    </CardTitle>
                    <CardDescription>
                        {paused ? "Live stream paused" : "Auto-refreshing every 10s"} · {filtered.length} event(s)
                    </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="secondary" onClick={onTogglePaused}>
                        {paused ? (
                            <>
                                <Play className="h-3.5 w-3.5" /> Resume
                            </>
                        ) : (
                            <>
                                <Pause className="h-3.5 w-3.5" /> Pause
                            </>
                        )}
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleDownload} disabled={filtered.length === 0}>
                        <Download className="h-3.5 w-3.5" /> Download
                    </Button>
                </div>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="relative flex-1">
                        <Search className="absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-subtle-foreground" />
                        <Input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search tasks or event ID..."
                            className="pl-8"
                        />
                    </div>
                    <Select value={statusFilter} onValueChange={setStatusFilter}>
                        <SelectTrigger className="w-full sm:w-44">
                            <SelectValue placeholder="Status" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">All statuses</SelectItem>
                            <SelectItem value="complete">Completed</SelectItem>
                            <SelectItem value="pending">Running / Pending</SelectItem>
                            <SelectItem value="failed">Failed</SelectItem>
                        </SelectContent>
                    </Select>
                </div>

                {filtered.length === 0 ? (
                    <EmptyState
                        icon={<Activity className="h-5 w-5" />}
                        title="No matching events"
                        description="Adjust your search query or status filter."
                    />
                ) : (
                    <div className="overflow-hidden rounded-lg border border-border bg-surface-sunken">
                        <Table>
                            <TableHeader>
                                <TableRow className="hover:bg-transparent">
                                    <TableHead>Event / Task</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>Duration</TableHead>
                                    <TableHead className="text-right">Timestamp</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filtered.map((t) => {
                                    const s = t.status.toLowerCase();
                                    const tone =
                                        s === "complete" || s === "completed" || s === "success"
                                            ? "running"
                                            : s === "failed" || s === "error"
                                              ? "stopped"
                                              : "pending";
                                    return (
                                        <TableRow key={t.id}>
                                            <TableCell className="font-medium">{t.type}</TableCell>
                                            <TableCell>
                                                <StatusBadge label={t.status} tone={tone} />
                                            </TableCell>
                                            <TableCell className="font-mono text-xs tabular-nums text-muted-foreground">
                                                {t.durationSeconds != null ? `${t.durationSeconds.toFixed(1)}s` : "—"}
                                            </TableCell>
                                            <TableCell className="text-right text-xs text-muted-foreground">
                                                {t.requestedAt ? new Date(t.requestedAt).toLocaleString() : "—"}
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

// ── Settings Tab (Rename, Hostname, Tags, Renewal Info) ──────

function SettingsTab({
    server,
    vfData,
    serverId,
    name,
    setName,
    hostname,
    setHostname,
    onSaveSettings,
    savingSettings,
    isSuspended,
}: {
    server: ClientServer;
    vfData: Record<string, any> | null;
    serverId: string;
    name: string;
    setName: (v: string) => void;
    hostname: string;
    setHostname: (v: string) => void;
    onSaveSettings: () => void;
    savingSettings: boolean;
    isSuspended?: boolean;
}) {
    const storageKey = `cratehost.server.tags.${serverId}`;
    const [tags, setTags] = useState<string[]>([]);
    const [tagInput, setTagInput] = useState("");

    useEffect(() => {
        try {
            const raw = window.localStorage.getItem(storageKey);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) setTags(parsed.map(String));
            }
        } catch {
            // ignore
        }
    }, [storageKey]);

    const persistTags = (next: string[]) => {
        setTags(next);
        try {
            window.localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
            // ignore
        }
    };

    const addTag = (e: React.FormEvent) => {
        e.preventDefault();
        const cleaned = tagInput.trim();
        if (!cleaned) return;
        if (tags.includes(cleaned)) {
            setTagInput("");
            return;
        }
        persistTags([...tags, cleaned]);
        setTagInput("");
        toast.success("Tag added");
    };

    const removeTag = (tag: string) => {
        persistTags(tags.filter((t) => t !== tag));
    };

    const ip = vfData?.network?.primary?.ipv4?.[0]?.address || server.ip || null;
    const rDns =
        vfData?.network?.primary?.ipv4?.[0]?.reverseDns ||
        vfData?.network?.primary?.ipv4?.[0]?.ptr ||
        (ip ? `ip-${ip.replace(/\./g, "-")}.cratehost.in` : hostname);
    const renewalDate = server.renewal ? new Date(server.renewal) : null;

    return (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
                <CardHeader>
                    <CardTitle>Identity &amp; Hostname</CardTitle>
                    <CardDescription>Update the display label and system hostname</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-muted-foreground">Display Name</label>
                        <Input
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="My VPS"
                            disabled={isSuspended}
                        />
                    </div>
                    <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-muted-foreground">Hostname</label>
                        <Input
                            value={hostname}
                            onChange={(e) => setHostname(e.target.value)}
                            placeholder="srv-01.example.com"
                            disabled={isSuspended}
                        />
                    </div>
                    <Button
                        variant="primary"
                        loading={savingSettings}
                        disabled={isSuspended}
                        onClick={onSaveSettings}
                    >
                        Save Settings
                    </Button>
                </CardContent>
            </Card>

            <div className="space-y-4">
                {/* Tags */}
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Tag className="h-4 w-4 text-primary" />
                            Tags
                        </CardTitle>
                        <CardDescription>Organize this server with custom environment tags</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <form onSubmit={addTag} className="flex gap-2">
                            <Input
                                value={tagInput}
                                onChange={(e) => setTagInput(e.target.value)}
                                placeholder="e.g. production, db-primary"
                            />
                            <Button type="submit" variant="secondary">
                                <Plus className="h-3.5 w-3.5" /> Add
                            </Button>
                        </form>
                        {tags.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                                {tags.map((tag) => (
                                    <Badge key={tag} variant="secondary" className="gap-1.5 pr-1">
                                        <span>{tag}</span>
                                        <button
                                            type="button"
                                            onClick={() => removeTag(tag)}
                                            className="rounded-sm px-1 text-muted-foreground hover:text-foreground"
                                            aria-label={`Remove tag ${tag}`}
                                        >
                                            ×
                                        </button>
                                    </Badge>
                                ))}
                            </div>
                        ) : (
                            <p className="text-xs text-muted-foreground">No tags assigned.</p>
                        )}
                    </CardContent>
                </Card>

                {/* Renewal & Metadata */}
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Calendar className="h-4 w-4 text-primary" />
                            Renewal &amp; DNS
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="divide-y divide-border text-sm">
                        <div className="flex items-center justify-between py-2.5">
                            <span className="text-xs text-muted-foreground">Next Renewal</span>
                            <span className="font-mono text-xs font-medium text-foreground">
                                {renewalDate && !Number.isNaN(renewalDate.getTime())
                                    ? renewalDate.toLocaleDateString("en-US", {
                                          year: "numeric",
                                          month: "short",
                                          day: "numeric",
                                      })
                                    : "Managed / Auto"}
                            </span>
                        </div>
                        <div className="flex items-center justify-between py-2.5">
                            <span className="text-xs text-muted-foreground">Reverse DNS (PTR)</span>
                            <span className="font-mono text-xs font-medium text-foreground">{rDns}</span>
                        </div>
                        <div className="flex items-center justify-between py-2.5">
                            <span className="text-xs text-muted-foreground">Created</span>
                            <span className="font-mono text-xs font-medium text-foreground">
                                {server.created ? new Date(server.created).toLocaleDateString() : "—"}
                            </span>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}

// ── Dispatcher ───────────────────────────────────────────────

export function DetailTabs({
    activeTab,
    server,
    vfData,
    serverId,
    caps,
    name,
    setName,
    hostname,
    setHostname,
    onSaveSettings,
    savingSettings,
    isSuspended,
    telemetry,
    cpuPct,
    memPct,
    memUsedGb,
    memTotalGb,
    diskTotalGb,
    tasks,
    logsPaused,
    onToggleLogsPaused,
}: DetailTabsProps) {
    const ip = vfData?.network?.primary?.ipv4?.[0]?.address || server.ip || null;
    const ipv6 = vfData?.network?.primary?.ipv6?.[0]?.address || vfData?.ipv6 || null;
    const traffic = vfData?.state?.trafficAvailable === false
        ? null
        : vfData?.state?.network?.primary?.traffic;
    const toGib = (value: unknown): number | null => {
        if (value == null || value === "") return null;
        const num = Number(value);
        return Number.isFinite(num) ? num / (1024 * 1024 * 1024) : null;
    };
    const rxGb = toGib(traffic?.rx);
    const txGb = toGib(traffic?.tx);
    const totalGb = toGib(traffic?.total) ?? (rxGb != null && txGb != null ? rxGb + txGb : null);

    let allowanceGb: number | null = null;
    const limit = vfData?.network?.primary?.limit;
    if (limit) {
        const num = parseFloat(String(limit));
        if (!Number.isNaN(num)) allowanceGb = String(limit).toUpperCase().includes("TB") ? num * 1024 : num;
    }

    switch (activeTab) {
        case "monitoring":
            return (
                <MonitoringTab
                    telemetry={telemetry}
                    cpuPct={cpuPct}
                    memPct={memPct}
                    memUsedGb={memUsedGb}
                    memTotalGb={memTotalGb}
                    diskTotalGb={diskTotalGb}
                    rxGb={rxGb}
                    txGb={txGb}
                    totalGb={totalGb}
                    allowanceGb={allowanceGb}
                />
            );
        case "storage":
            return <StorageTab serverId={serverId} caps={caps} isSuspended={isSuspended} />;
        case "networking":
            return (
                <NetworkingTab
                    serverId={serverId}
                    vfData={vfData}
                    ip={ip}
                    ipv6={ipv6}
                    rxGb={rxGb}
                    txGb={txGb}
                    totalGb={totalGb}
                    allowanceGb={allowanceGb}
                    isSuspended={isSuspended}
                />
            );
        case "access":
            return <AccessTab serverId={serverId} isSuspended={isSuspended} />;
        case "logs":
            return (
                <LogsTab
                    serverId={serverId}
                    tasks={tasks}
                    paused={logsPaused}
                    onTogglePaused={onToggleLogsPaused}
                />
            );
        case "settings":
            return (
                <SettingsTab
                    server={server}
                    vfData={vfData}
                    serverId={serverId}
                    name={name}
                    setName={setName}
                    hostname={hostname}
                    setHostname={setHostname}
                    onSaveSettings={onSaveSettings}
                    savingSettings={savingSettings}
                    isSuspended={isSuspended}
                />
            );
        default:
            return null;
    }
}

export default DetailTabs;
