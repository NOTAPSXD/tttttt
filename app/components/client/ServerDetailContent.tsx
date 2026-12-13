"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import {
    RefreshCw,
    RotateCcw,
    KeyRound,
    Play,
    Square,
    Power,
    Copy,
    Check,
    Cpu,
    MemoryStick,
    HardDrive,
    ShieldOff,
    CheckCircle2,
    Terminal,
    Server as ServerIcon,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/app/components/ui/card";
import { Button } from "@/app/components/ui/button";
import { Badge, StatusBadge } from "@/app/components/ui/badge";
import { ResourceBar } from "@/app/components/ui/progress";
import { ConfirmDialog, DestructiveActionDialog } from "@/app/components/ui/dialog";
import OsIcon from "@/app/components/client/OsIcon";
import { DetailTabs, DetailTab } from "@/app/components/client/DetailTabs";
import { TaskTable } from "@/app/components/client/TaskTable";
import { TrafficChart } from "@/app/components/client/TrafficChart";
import { usePolling } from "@/app/hooks/usePolling";
import {
    ClientServer,
    resolveServerStatus,
    providerStateFromRaw,
    clampPercent,
    parseCpuPercent,
    parseMemoryMb,
    parseMemUsedMb,
    formatGib,
    formatDateTime,
    locationLabel,
} from "@/lib/clientserver";
import { cn } from "@/app/components/ui/cn";

interface ServerDetailContentProps {
    serverId: string;
    initial: ClientServer;
    providerType?: string | null;
}

type PowerAction = "boot" | "shutdown" | "powerOff" | "restart";

const POWER_ACTIONS: Array<{
    key: PowerAction;
    label: string;
    transitionLabel: string;
    icon: React.ReactNode;
    needsRunning: boolean;
    danger?: boolean;
}> = [
    { key: "boot", label: "Start", transitionLabel: "Queued → Starting...", icon: <Play className="h-3.5 w-3.5" />, needsRunning: false },
    { key: "restart", label: "Restart", transitionLabel: "Queued → Restarting...", icon: <RotateCcw className="h-3.5 w-3.5" />, needsRunning: true },
    { key: "shutdown", label: "Stop", transitionLabel: "Queued → Stopping...", icon: <Square className="h-3.5 w-3.5" />, needsRunning: true },
    { key: "powerOff", label: "Force Stop", transitionLabel: "Queued → Powering off...", icon: <Power className="h-3.5 w-3.5" />, needsRunning: true, danger: true },
];

const POWER_TOAST: Record<PowerAction, string> = {
    boot: "Start request queued",
    shutdown: "Stop request queued",
    powerOff: "Force stop request queued",
    restart: "Restart request queued",
};

const STATUS_META: Record<string, { tone: "running" | "stopped" | "pending" | "suspended"; label: string }> = {
    RUNNING: { tone: "running", label: "Running" },
    STOPPED: { tone: "stopped", label: "Stopped" },
    OFFLINE: { tone: "stopped", label: "Stopped" },
    SUSPENDED: { tone: "suspended", label: "Suspended" },
    PROVISIONING: { tone: "pending", label: "Provisioning" },
    UNKNOWN: { tone: "stopped", label: "Stopped" },
};

function extractErrorMessage(error: unknown): string {
    if (axios.isAxiosError(error)) {
        const data = error.response?.data as { error?: string } | undefined;
        if (data?.error) return data.error;
    }
    return "Action could not be completed";
}

function CopyIpButton({ value }: { value: string }) {
    const [copied, setCopied] = useState(false);
    return (
        <button
            type="button"
            onClick={async () => {
                try {
                    await navigator.clipboard.writeText(value);
                    setCopied(true);
                    toast.success("IPv4 copied to clipboard", { description: value });
                    setTimeout(() => setCopied(false), 1500);
                } catch {
                    toast.error("Could not copy to clipboard");
                }
            }}
            className="inline-flex items-center gap-1.5 rounded-sm border border-border bg-surface-sunken px-2 py-0.5 font-mono text-xs tabular-nums text-foreground transition-colors hover:border-border-strong hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label={`Copy IPv4 address ${value}`}
        >
            <span>{value}</span>
            {copied ? (
                <Check className="h-3 w-3 text-status-running" aria-hidden="true" />
            ) : (
                <Copy className="h-3 w-3 text-subtle-foreground" aria-hidden="true" />
            )}
        </button>
    );
}

function meterColor(pct: number): "primary" | "pending" | "stopped" {
    if (pct >= 90) return "stopped";
    if (pct >= 70) return "pending";
    return "primary";
}

export default function ServerDetailContent({ serverId, initial, providerType }: ServerDetailContentProps) {
    const [vfData, setVfData] = useState<Record<string, any> | null>(initial.vfDetails);
    const [name, setName] = useState(initial.name);
    const [savingName, setSavingName] = useState(false);
    const [activeTab, setActiveTab] = useState<DetailTab>("overview");
    const [action, setAction] = useState<PowerAction | null>(null);
    const [powerOffOpen, setPowerOffOpen] = useState(false);
    const [rebuildOpen, setRebuildOpen] = useState(false);
    const [passwordOpen, setPasswordOpen] = useState(false);
    const [resettingPassword, setResettingPassword] = useState(false);
    const [passwordDispatched, setPasswordDispatched] = useState(false);

    const { data: polled, error: pollError, lastUpdated, refresh } = usePolling(
        async () => {
            const res = await axios.get<Record<string, any>>(`/api/vps/${serverId}/stats`);
            return res.data;
        },
        5000,
        true,
    );

    const { data: tasks } = usePolling<Record<string, any>[]>(
        async () => {
            try {
                const res = await axios.get<Record<string, any>[]>(`/api/vps/${serverId}/tasks`);
                return res.data;
            } catch {
                return [];
            }
        },
        10000,
        true,
    );

    useEffect(() => {
        if (polled) setVfData(polled);
    }, [polled]);

    const rawStatus = resolveServerStatus({
        providerType: providerType || "provider_a",
        state: providerStateFromRaw(vfData),
        cachedStatus: initial.status,
        suspended: initial.suspended,
    }).label;

    const statusMeta = STATUS_META[rawStatus] || STATUS_META.UNKNOWN;
    const isRunning = statusMeta.tone === "running";
    const isSuspended = initial.suspended || statusMeta.tone === "suspended";

    // Telemetry parsing
    const liveStats = (vfData?.stats as Record<string, any> | undefined) || {};
    const cpuPct = clampPercent(parseCpuPercent(liveStats.cpu ?? vfData?.cpuUsage));
    const memTotalMb = parseMemoryMb(vfData?.memory ?? initial.memoryTotalMb);
    const memUsedMb = parseMemUsedMb(liveStats.memory ?? vfData?.memoryUsed ?? 0);
    const memPct = memTotalMb > 0 ? clampPercent(Math.round((memUsedMb / memTotalMb) * 100)) : 0;

    const parsedCapacity = parseInt(String(initial.capacity || "0"), 10) || 0;
    const diskTotalGb = Math.max(0, Math.round(Number((initial as any).storageTotalGb ?? parsedCapacity)));
    const diskUsedGb = Math.min(diskTotalGb, Math.max(0, Math.round(Number((initial as any).storageUsedGb ?? 0))));
    const diskPct = diskTotalGb > 0 ? clampPercent(Math.round((diskUsedGb / diskTotalGb) * 100)) : 0;

    const ip = initial.ip || (Array.isArray(vfData?.ips) ? vfData?.ips[0] : "") || vfData?.network?.primary?.ipv4?.[0]?.address || "";
    const loc = locationLabel(initial.location);
    const cores = parseCpuCoresSafe(initial.cpuCores, 1);

    // Network summary for TrafficChart
    const rxGb = (vfData?.state?.network?.primary?.traffic?.rx || 0) / (1024 * 1024 * 1024);
    const txGb = (vfData?.state?.network?.primary?.traffic?.tx || 0) / (1024 * 1024 * 1024);
    const totalGb = (vfData?.state?.network?.primary?.traffic?.total || 0) / (1024 * 1024 * 1024);
    let allowanceGb: number | null = null;
    const rawLimit = vfData?.network?.primary?.limit;
    if (rawLimit) {
        const num = parseFloat(String(rawLimit));
        if (!Number.isNaN(num)) allowanceGb = String(rawLimit).toUpperCase().includes("TB") ? num * 1024 : num;
    }

    // Spec well values
    const hostname = vfData?.hostname || initial.hostname || name;
    const rDns =
        vfData?.network?.primary?.ipv4?.[0]?.reverseDns ||
        vfData?.network?.primary?.ipv4?.[0]?.ptr ||
        (ip ? `ip-${ip.replace(/\./g, "-")}.vexanode.gg` : "—");
    const loader = (vfData?.uefi ?? initial.vfDetails?.uefi) !== undefined
        ? ((vfData?.uefi ?? initial.vfDetails?.uefi) ? "UEFI" : "BIOS")
        : "BIOS";
    const macAddr = vfData?.network?.primary?.mac || "—";

    const handlePower = async (pAction: PowerAction) => {
        if (pAction === "powerOff") {
            setPowerOffOpen(true);
            return;
        }
        await executePower(pAction);
    };

    const executePower = async (pAction: PowerAction) => {
        setAction(pAction);
        try {
            await axios.post(`/api/vps/${serverId}/power`, { action: pAction });
            toast.success(POWER_TOAST[pAction]);
            setTimeout(() => refresh(), 1200);
        } catch (e) {
            toast.error(extractErrorMessage(e));
        } finally {
            setAction(null);
            setPowerOffOpen(false);
        }
    };

    const handleRename = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!name.trim() || name === initial.name) return;
        setSavingName(true);
        try {
            await axios.post(`/api/vps/${serverId}/rename`, { name: name.trim() });
            toast.success("Server renamed successfully");
        } catch (e) {
            toast.error(extractErrorMessage(e));
            setName(initial.name);
        } finally {
            setSavingName(false);
        }
    };

    const resetPassword = async () => {
        setResettingPassword(true);
        setPasswordDispatched(false);
        setPasswordOpen(true);
        try {
            await axios.post(`/api/vps/${serverId}/reset-password`);
            setPasswordDispatched(true);
            toast.success("Password reset instructions dispatched");
        } catch (e) {
            toast.error(extractErrorMessage(e));
            setPasswordOpen(false);
        } finally {
            setResettingPassword(false);
        }
    };

    const doRebuild = async () => {
        setRebuildOpen(false);
        toast.info("OS Rebuild", {
            description: "Operating system reinstallation has been requested. You will receive an update once finished.",
        });
    };

    const tabs: Array<{ key: DetailTab; label: string }> = [
        { key: "overview", label: "Overview" },
        { key: "network", label: "Network" },
        { key: "storage", label: "Storage" },
        { key: "backups", label: "Backups" },
        { key: "sharing", label: "Sharing" },
        { key: "media", label: "Media" },
        { key: "options", label: "Options" },
    ];

    const activeActionMeta = action ? POWER_ACTIONS.find((p) => p.key === action) : null;

    return (
        <div className="space-y-5 pb-24 md:pb-8">
            {/* Top Summary Header Card */}
            <Card className="p-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex min-w-0 items-start gap-3.5">
                        <OsIcon os={initial.os.icon} size={44} />
                        <div className="min-w-0 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                                <h1 className="truncate text-xl font-semibold tracking-tight text-foreground">
                                    {name}
                                </h1>
                                <span className="rounded-sm border border-border bg-surface-sunken px-2 py-0.5 font-mono text-[11px] tabular-nums text-muted-foreground">
                                    {serverId.slice(-8)}
                                </span>
                                <StatusBadge
                                    label={statusMeta.label}
                                    tone={statusMeta.tone}
                                    pulse={statusMeta.tone === "pending"}
                                />
                                {activeActionMeta && (
                                    <StatusBadge
                                        label={activeActionMeta.transitionLabel}
                                        tone="pending"
                                        pulse
                                    />
                                )}
                                <Badge variant="default">{initial.os.label}</Badge>
                            </div>

                            <div className="flex flex-wrap items-center gap-2.5 text-xs text-muted-foreground">
                                {ip ? (
                                    <CopyIpButton value={ip} />
                                ) : (
                                    <span className="font-mono text-subtle-foreground">No IP attached</span>
                                )}
                                <span className="text-border-strong">·</span>
                                <span className="inline-flex items-center gap-1">
                                    <span>{initial.locationFlag}</span>
                                    <span>{loc}</span>
                                </span>
                                <span className="text-border-strong">·</span>
                                {pollError ? (
                                    <span className="text-status-stopped">Telemetry offline</span>
                                ) : (
                                    <span className="tabular-nums">
                                        {lastUpdated
                                            ? `Updated ${Math.max(0, Math.round((Date.now() - lastUpdated) / 1000))}s ago`
                                            : "Connecting…"}
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Power Action Toolbar + VNC Console */}
                    <div className="flex flex-wrap items-center gap-1.5">
                        {POWER_ACTIONS.map((pa) => {
                            const disabled =
                                Boolean(action) ||
                                isSuspended ||
                                (pa.needsRunning && !isRunning) ||
                                (!pa.needsRunning && isRunning);
                            return (
                                <Button
                                    key={pa.key}
                                    size="sm"
                                    variant={pa.danger ? "danger" : "secondary"}
                                    disabled={disabled}
                                    loading={action === pa.key}
                                    onClick={() => handlePower(pa.key)}
                                >
                                    {pa.icon}
                                    <span>{pa.label}</span>
                                </Button>
                            );
                        })}

                        <a
                            href={`/api/vps/${serverId}/vnc`}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-disabled={isSuspended}
                            className={cn(
                                "inline-flex h-[30px] items-center gap-1.5 rounded-sm border border-primary bg-primary px-2.5 text-xs font-medium text-primary-foreground transition-colors duration-150 hover:border-primary-hover hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                                isSuspended && "pointer-events-none opacity-50",
                            )}
                        >
                            <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>VNC Console</span>
                        </a>

                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => refresh()}
                            loading={Boolean(action)}
                            title="Refresh status"
                            aria-label="Refresh status"
                        >
                            <RefreshCw className="h-3.5 w-3.5" />
                        </Button>
                    </div>
                </div>
            </Card>

            {/* Suspended Alert Banner */}
            {isSuspended && (
                <div
                    className="flex items-center gap-3 rounded-md border border-status-pending/30 bg-status-pending-bg p-4 text-xs text-status-pending"
                    role="alert"
                >
                    <ShieldOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <div>
                        <p className="font-semibold text-foreground">Server Suspended</p>
                        <p className="mt-0.5 text-muted-foreground">
                            This node is inactive. Control operations and network access are suspended. Contact support for assistance.
                        </p>
                    </div>
                </div>
            )}

            {/* Crisp Bottom-Bordered Navigation Tabs */}
            <nav className="flex gap-6 overflow-x-auto border-b border-border" aria-label="Server sections">
                {tabs.map((t) => (
                    <button
                        key={t.key}
                        type="button"
                        onClick={() => setActiveTab(t.key)}
                        className={cn(
                            "-mb-px border-b-2 px-0.5 pb-2.5 pt-1 text-[13px] font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                            activeTab === t.key
                                ? "border-primary text-foreground"
                                : "border-transparent text-muted-foreground hover:text-foreground",
                        )}
                    >
                        {t.label}
                    </button>
                ))}
            </nav>

            {activeTab === "overview" ? (
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                    {/* Left: Telemetry, Traffic, Management & Activity */}
                    <div className="space-y-5 lg:col-span-2">
                        {/* Metric Meters */}
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <Card className="p-4">
                                <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
                                    <span className="flex items-center gap-1.5 font-medium">
                                        <Cpu className="h-3.5 w-3.5 text-subtle-foreground" /> CPU
                                    </span>
                                    <span className="font-mono text-sm font-semibold tabular-nums text-foreground">
                                        {cpuPct}%
                                    </span>
                                </div>
                                <ResourceBar value={cpuPct} color={meterColor(cpuPct)} height="sm" />
                                <p className="mt-2 text-[11px] tabular-nums text-muted-foreground">
                                    {cores} vCPU core{cores > 1 ? "s" : ""}
                                </p>
                            </Card>

                            <Card className="p-4">
                                <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
                                    <span className="flex items-center gap-1.5 font-medium">
                                        <MemoryStick className="h-3.5 w-3.5 text-subtle-foreground" /> Memory
                                    </span>
                                    <span className="font-mono text-sm font-semibold tabular-nums text-foreground">
                                        {memPct}%
                                    </span>
                                </div>
                                <ResourceBar value={memPct} color={meterColor(memPct)} height="sm" />
                                <p className="mt-2 text-[11px] tabular-nums text-muted-foreground">
                                    {memUsedMb > 0 ? `${formatGib(memUsedMb / 1024)} / ` : ""}
                                    {formatGib(memTotalMb / 1024)} allocated
                                </p>
                            </Card>

                            <Card className="p-4">
                                <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
                                    <span className="flex items-center gap-1.5 font-medium">
                                        <HardDrive className="h-3.5 w-3.5 text-subtle-foreground" /> Disk
                                    </span>
                                    <span className="font-mono text-sm font-semibold tabular-nums text-foreground">
                                        {diskPct}%
                                    </span>
                                </div>
                                <ResourceBar value={diskPct} color={meterColor(diskPct)} height="sm" />
                                <p className="mt-2 text-[11px] tabular-nums text-muted-foreground">
                                    {diskTotalGb > 0 ? `${diskUsedGb} GB of ${diskTotalGb} GB` : "Quota configured"}
                                </p>
                            </Card>
                        </div>

                        {/* Network Traffic (if data exists) */}
                        <TrafficChart
                            traffic={{
                                rxGb,
                                txGb,
                                totalGb,
                                allowanceGb,
                                percentUsed: allowanceGb ? clampPercent((totalGb / allowanceGb) * 100) : 0,
                            }}
                        />

                        {/* Server Management */}
                        <Card>
                            <CardHeader>
                                <CardTitle>Server Management</CardTitle>
                                <CardDescription>Administrative controls and identity configuration</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <form onSubmit={handleRename} className="flex flex-col gap-2 sm:flex-row sm:items-center">
                                    <div className="relative flex-1">
                                        <input
                                            type="text"
                                            value={name}
                                            onChange={(e) => setName(e.target.value)}
                                            className="h-9 w-full rounded-sm border border-border bg-surface-sunken px-3 text-[13px] text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/20"
                                            placeholder="Server hostname"
                                            disabled={savingName}
                                        />
                                    </div>
                                    <Button type="submit" size="sm" variant="secondary" loading={savingName} disabled={name === initial.name}>
                                        Save Hostname
                                    </Button>
                                </form>

                                <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                                    <Button
                                        size="sm"
                                        variant="secondary"
                                        onClick={resetPassword}
                                        disabled={isSuspended}
                                    >
                                        <KeyRound className="h-3.5 w-3.5" />
                                        <span>Reset Root Password</span>
                                    </Button>

                                    <Button
                                        size="sm"
                                        variant="danger"
                                        onClick={() => setRebuildOpen(true)}
                                        disabled={isSuspended}
                                    >
                                        <span>Rebuild OS</span>
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Activity Log */}
                        <TaskTable
                            tasks={(tasks ?? []).map((t: any, idx: number) => {
                                const rawAction = String(t.action || t.type || t.name || t.reference || "Server operation");
                                const formattedType = rawAction
                                    .replace(/_/g, " ")
                                    .replace(/\b\w/g, (c) => c.toUpperCase());

                                const startedIso = t.started || t.startedAt || t.createdAt || t.created || null;
                                const finishedIso = t.finished || t.finishedAt || t.completedAt || t.updated || null;

                                let durationSeconds: number | null = typeof t.durationSeconds === "number" ? t.durationSeconds : null;
                                if (durationSeconds == null && startedIso && finishedIso) {
                                    const s = new Date(startedIso).getTime();
                                    const f = new Date(finishedIso).getTime();
                                    if (!Number.isNaN(s) && !Number.isNaN(f) && f >= s) {
                                        durationSeconds = (f - s) / 1000;
                                    }
                                }

                                return {
                                    id: String(t.id || t.reference || `task-${idx}-${startedIso || idx}`),
                                    serverId: initial.id,
                                    serverName: initial.name,
                                    type: formattedType,
                                    status: String(t.status || (t.completed ? "complete" : "unknown")),
                                    requestedAt: startedIso ? new Date(startedIso).toISOString() : null,
                                    durationSeconds,
                                };
                            })}
                            title="Activity Log"
                            description="Recorded operations and lifecycle events"
                            emptyText="No recent operations recorded."
                            collapsible
                        />
                    </div>

                    {/* Right: Inset Specification Well */}
                    <div className="lg:col-span-1">
                        <Card>
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <ServerIcon className="h-4 w-4 text-subtle-foreground" aria-hidden="true" />
                                    Instance Specifications
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="divide-y divide-border rounded-sm border border-border bg-surface-sunken px-3.5 py-1 font-mono text-xs tabular-nums">
                                    {[
                                        { label: "vCPU", value: `${cores} Core${cores > 1 ? "s" : ""}` },
                                        { label: "RAM", value: formatGib(memTotalMb / 1024) },
                                        { label: "Storage", value: diskTotalGb > 0 ? `${diskTotalGb} GB NVMe` : "—" },
                                        { label: "IPv4", value: ip || "—" },
                                        { label: "MAC", value: macAddr },
                                        { label: "Hostname", value: hostname },
                                        { label: "rDNS", value: rDns },
                                        { label: "Loader", value: loader },
                                        { label: "Location", value: loc },
                                        { label: "Created", value: initial.created ? formatDateTime(initial.created) : "—" },
                                    ].map((spec) => (
                                        <div key={spec.label} className="flex items-center justify-between gap-3 py-2.5">
                                            <span className="text-muted-foreground">{spec.label}</span>
                                            <span className="truncate text-right text-foreground">{spec.value}</span>
                                        </div>
                                    ))}
                                </div>
                            </CardContent>
                        </Card>
                    </div>
                </div>
            ) : (
                <DetailTabs
                    activeTab={activeTab}
                    server={initial}
                    vfData={vfData}
                    serverId={serverId}
                    name={name}
                    setName={setName}
                    onSaveName={() => handleRename({ preventDefault: () => {} } as any)}
                    savingName={savingName}
                />
            )}

            {/* Force Stop Destructive Dialog */}
            <DestructiveActionDialog
                open={powerOffOpen}
                onCancel={() => setPowerOffOpen(false)}
                onConfirm={() => executePower("powerOff")}
                title="Force Stop Server"
                description={`This immediately cuts power to ${name}. Unsaved data in cache may be corrupted. For a clean stop, use Stop.`}
                confirmLabel="Force Stop"
                matchPhrase={name}
                loading={action === "powerOff"}
            />

            {/* Rebuild OS Destructive Dialog */}
            <DestructiveActionDialog
                open={rebuildOpen}
                onCancel={() => setRebuildOpen(false)}
                onConfirm={doRebuild}
                title="Rebuild Server"
                description={`Rebuilding ${name} wipes the primary storage volume and installs a fresh operating system image. All existing files will be permanently lost.`}
                confirmLabel="Confirm Rebuild"
                matchPhrase="REBUILD"
            />

            {/* Root Password Notification Dialog */}
            <ConfirmDialog
                open={passwordOpen}
                onCancel={() => setPasswordOpen(false)}
                onConfirm={() => setPasswordOpen(false)}
                title="Root Password Reset"
                confirmLabel="Done"
                cancelLabel="Close"
            >
                <div className="space-y-3 py-2 text-sm text-muted-foreground">
                    {resettingPassword ? (
                        <div className="flex items-center justify-center gap-2.5 py-4 text-center">
                            <RefreshCw className="h-4 w-4 animate-spin text-primary" />
                            <span>Requesting password rotation…</span>
                        </div>
                    ) : passwordDispatched ? (
                        <div className="space-y-1 rounded-sm border border-status-running/25 bg-status-running-bg p-4 text-status-running">
                            <p className="flex items-center gap-1.5 font-semibold">
                                <CheckCircle2 className="h-4 w-4" /> Password Reset Requested
                            </p>
                            <p className="text-xs text-muted-foreground">
                                A secure credential notification has been dispatched to your verified account email address.
                            </p>
                        </div>
                    ) : (
                        <p>Initiating credential reset...</p>
                    )}
                </div>
            </ConfirmDialog>
        </div>
    );
}

function parseCpuCoresSafe(raw: unknown, fallback: number): number {
    const s = String(raw ?? "");
    const m = s.match(/(\d+)\s*core/i);
    return m ? parseInt(m[1], 10) : fallback;
}
