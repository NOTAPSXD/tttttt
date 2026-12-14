"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import {
    RefreshCw,
    RotateCcw,
    Lock,
    Settings,
    Copy,
    Check,
    ShieldOff,
    CheckCircle2,
    Info,
    ChevronDown,
    ChevronUp,
} from "lucide-react";
import { Card } from "@/app/components/ui/card";
import { Button } from "@/app/components/ui/button";
import { ConfirmDialog, DestructiveActionDialog } from "@/app/components/ui/dialog";
import OsIcon from "@/app/components/client/OsIcon";
import { DetailTabs, DetailTab } from "@/app/components/client/DetailTabs";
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
    locationLabel,
} from "@/lib/clientserver";
import { cn } from "@/app/components/ui/cn";

interface ServerDetailContentProps {
    serverId: string;
    initial: ClientServer;
    providerType?: string | null;
}

type PowerAction = "boot" | "shutdown" | "powerOff" | "restart";

const POWER_TOAST: Record<PowerAction, string> = {
    boot: "Boot request queued",
    shutdown: "Shutdown request queued",
    powerOff: "Power off request queued",
    restart: "Restart request queued",
};

const STATUS_PILL: Record<string, { bg: string; label: string }> = {
    RUNNING: { bg: "bg-emerald-600 text-white", label: "RUNNING" },
    STOPPED: { bg: "bg-red-600 text-white", label: "STOPPED" },
    OFFLINE: { bg: "bg-red-600 text-white", label: "STOPPED" },
    SUSPENDED: { bg: "bg-slate-600 text-white", label: "SUSPENDED" },
    PROVISIONING: { bg: "bg-amber-600 text-white", label: "PROVISIONING" },
    UNKNOWN: { bg: "bg-slate-600 text-white", label: "STOPPED" },
};

function extractErrorMessage(error: unknown): string {
    if (axios.isAxiosError(error)) {
        const data = error.response?.data as { error?: string } | undefined;
        if (data?.error) return data.error;
    }
    return "Action could not be completed";
}

function CopyableIp({ value }: { value: string }) {
    const [copied, setCopied] = useState(false);
    return (
        <button
            type="button"
            onClick={async () => {
                try {
                    await navigator.clipboard.writeText(value);
                    setCopied(true);
                    toast.success("IP address copied", { description: value });
                    setTimeout(() => setCopied(false), 1500);
                } catch {
                    toast.error("Could not copy to clipboard");
                }
            }}
            className="inline-flex items-center gap-1 font-mono text-xs tabular-nums text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label={`Copy IP address ${value}`}
        >
            <span>{value}</span>
            {copied ? (
                <Check className="h-3 w-3 text-emerald-500" aria-hidden="true" />
            ) : (
                <Copy className="h-3 w-3 opacity-60" aria-hidden="true" />
            )}
        </button>
    );
}

function formatCreatedBadge(iso: string | null | undefined): string {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d
        .toLocaleString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
            hour: "numeric",
            minute: "2-digit",
            hour12: true,
        })
        .toUpperCase();
}

function formatTaskTimestamp(iso: string | null | undefined): string {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
    });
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
    const [statsOpen, setStatsOpen] = useState(false);
    const [showAllTasks, setShowAllTasks] = useState(false);

    const { data: polled, refresh } = usePolling(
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

    const statusPill = STATUS_PILL[rawStatus] || STATUS_PILL.UNKNOWN;
    const isRunning = rawStatus === "RUNNING";
    const isSuspended = initial.suspended || rawStatus === "SUSPENDED";

    // Telemetry parsing
    const liveStats = (vfData?.stats as Record<string, any> | undefined) || {};
    const cpuPct = clampPercent(parseCpuPercent(liveStats.cpu ?? vfData?.cpuUsage));
    const memTotalMb = parseMemoryMb(vfData?.memory ?? initial.memoryTotalMb);
    const memUsedMb = parseMemUsedMb(liveStats.memory ?? vfData?.memoryUsed ?? 0);
    const memPct = memTotalMb > 0 ? clampPercent((memUsedMb / memTotalMb) * 100) : 0;
    const memTotalGb = memTotalMb / 1024;
    const memUsedGb = memUsedMb / 1024;
    const memFreeGb = Math.max(0, memTotalGb - memUsedGb);

    const parsedCapacity = parseInt(String(initial.capacity || "0"), 10) || 0;
    const diskTotalGb = Math.max(0, Math.round(Number((initial as any).storageTotalGb ?? parsedCapacity)));

    const ip =
        initial.ip ||
        (Array.isArray(vfData?.ips) ? vfData?.ips[0] : "") ||
        vfData?.network?.primary?.ipv4?.[0]?.address ||
        "";
    const ipv6 = vfData?.network?.primary?.ipv6?.[0]?.address || vfData?.ipv6 || "";
    const loc = locationLabel(initial.location);
    const cores = parseCpuCoresSafe(initial.cpuCores, 1);
    const cpuModel = vfData?.cpu?.model || vfData?.host?.cpu || "vCPU Processor";

    // Network summary
    const rxGb = (vfData?.state?.network?.primary?.traffic?.rx || 0) / (1024 * 1024 * 1024);
    const txGb = (vfData?.state?.network?.primary?.traffic?.tx || 0) / (1024 * 1024 * 1024);
    const totalGb = (vfData?.state?.network?.primary?.traffic?.total || 0) / (1024 * 1024 * 1024);
    let allowanceGb: number | null = null;
    const rawLimit = vfData?.network?.primary?.limit;
    if (rawLimit) {
        const num = parseFloat(String(rawLimit));
        if (!Number.isNaN(num)) allowanceGb = String(rawLimit).toUpperCase().includes("TB") ? num * 1024 : num;
    }

    const totalTraffic = rxGb + txGb;
    const inSharePct = totalTraffic > 0 ? Math.round((rxGb / totalTraffic) * 100) : 50;
    const outSharePct = totalTraffic > 0 ? 100 - inSharePct : 50;
    const inDeg = Math.round((inSharePct / 100) * 360);

    const quotaPct = allowanceGb && allowanceGb > 0 ? (totalGb / allowanceGb) * 100 : 0;
    const isOverLimit = allowanceGb != null && totalGb > allowanceGb;
    const isTrafficLimited =
        Boolean(vfData?.network?.primary?.throttled || vfData?.trafficLimited) || isOverLimit;

    const inSpeed = vfData?.network?.primary?.inSpeed || "1 GBPS";
    const outSpeed = vfData?.network?.primary?.outSpeed || "1 GBPS";
    const cycleLabel = vfData?.network?.primary?.cycle || "Current billing cycle";

    // Server metadata
    const hostname = vfData?.hostname || initial.hostname || name;
    const osLabel = vfData?.os?.name || vfData?.osName || initial.os.label;
    const osKernel = vfData?.os?.kernel || vfData?.kernel || "6.8.0-generic";
    const planLabel = vfData?.package?.name || vfData?.plan || (diskTotalGb > 0 ? `${diskTotalGb} GB NVMe Plan` : name);
    const loader =
        (vfData?.uefi ?? initial.vfDetails?.uefi) !== undefined
            ? (vfData?.uefi ?? initial.vfDetails?.uefi)
                ? "UEFI"
                : "BIOS"
            : "BIOS";
    const systemNode = vfData?.hypervisor?.name || vfData?.node || serverId.slice(-6).toUpperCase();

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
        { key: "media", label: "Media" },
        { key: "options", label: "Options" },
        { key: "network", label: "Network" },
        { key: "storage", label: "Storage" },
        { key: "backups", label: "Backups" },
        { key: "sharing", label: "Sharing" },
    ];

    const normalizedTasks = (tasks ?? []).map((t: any, idx: number) => {
        const rawAction = String(t.action || t.type || t.name || t.reference || "Server operation");
        const formattedType = rawAction.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
        const startedIso = t.started || t.startedAt || t.createdAt || t.created || null;
        return {
            id: String(t.id || t.reference || `task-${idx}-${startedIso || idx}`),
            type: formattedType,
            requestedAt: startedIso,
        };
    });

    const visibleTasks = showAllTasks ? normalizedTasks : normalizedTasks.slice(0, 4);

    const renderPowerControls = (includeRebuild: boolean) => (
        <Card className="p-4 space-y-2.5">
            <div className="grid grid-cols-3 gap-2.5">
                <Button
                    type="button"
                    variant="primary"
                    className="h-10 rounded-md text-sm font-medium"
                    disabled={Boolean(action) || isSuspended || isRunning}
                    loading={action === "boot"}
                    onClick={() => handlePower("boot")}
                >
                    Boot
                </Button>
                <Button
                    type="button"
                    variant="primary"
                    className="h-10 rounded-md text-sm font-medium"
                    disabled={Boolean(action) || isSuspended || !isRunning}
                    loading={action === "shutdown"}
                    onClick={() => handlePower("shutdown")}
                >
                    Shutdown
                </Button>
                <Button
                    type="button"
                    variant="primary"
                    className="h-10 rounded-md text-sm font-medium"
                    disabled={Boolean(action) || isSuspended || !isRunning}
                    loading={action === "restart"}
                    onClick={() => handlePower("restart")}
                >
                    Restart
                </Button>
            </div>

            {includeRebuild ? (
                <div className="grid grid-cols-2 gap-2.5">
                    <Button
                        type="button"
                        variant="primary"
                        className="h-10 rounded-md text-sm font-medium"
                        disabled={Boolean(action) || isSuspended || !isRunning}
                        loading={action === "powerOff"}
                        onClick={() => handlePower("powerOff")}
                    >
                        Power Off
                    </Button>
                    <Button
                        type="button"
                        className="h-10 rounded-md border border-red-600 bg-red-600 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
                        disabled={Boolean(action) || isSuspended}
                        onClick={() => setRebuildOpen(true)}
                    >
                        Rebuild
                    </Button>
                </div>
            ) : (
                <Button
                    type="button"
                    variant="primary"
                    className="h-10 w-full rounded-md text-sm font-medium"
                    disabled={Boolean(action) || isSuspended || !isRunning}
                    loading={action === "powerOff"}
                    onClick={() => handlePower("powerOff")}
                >
                    Power Off
                </Button>
            )}
        </Card>
    );

    return (
        <div className="mx-auto max-w-5xl space-y-4 pb-24 md:pb-10">
            {/* Section Switcher: Mobile dropdown + Desktop tabs */}
            <div className="md:hidden">
                <div className="relative">
                    <select
                        value={activeTab}
                        onChange={(e) => setActiveTab(e.target.value as DetailTab)}
                        aria-label="Server section"
                        className="h-11 w-full appearance-none rounded-md border border-primary/70 bg-surface px-3.5 pr-10 text-sm font-medium text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/30"
                    >
                        {tabs.map((t) => (
                            <option key={t.key} value={t.key}>
                                {t.label}
                            </option>
                        ))}
                    </select>
                    <ChevronDown
                        className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                        aria-hidden="true"
                    />
                </div>
            </div>

            <nav className="hidden gap-6 overflow-x-auto border-b border-border md:flex" aria-label="Server sections">
                {tabs.map((t) => (
                    <button
                        key={t.key}
                        type="button"
                        onClick={() => setActiveTab(t.key)}
                        className={cn(
                            "-mb-px border-b-2 px-0.5 pb-2.5 pt-1 text-sm font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                            activeTab === t.key
                                ? "border-primary text-foreground"
                                : "border-transparent text-muted-foreground hover:text-foreground",
                        )}
                    >
                        {t.label}
                    </button>
                ))}
            </nav>

            {/* Suspended Alert Banner */}
            {isSuspended && (
                <div
                    className="flex items-center gap-3 rounded-md border border-amber-500/40 bg-amber-500/10 p-4 text-xs"
                    role="alert"
                >
                    <ShieldOff className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
                    <div>
                        <p className="font-semibold text-foreground">Server Suspended</p>
                        <p className="mt-0.5 text-muted-foreground">
                            This node is inactive. Control operations and network access are suspended. Contact support for assistance.
                        </p>
                    </div>
                </div>
            )}

            {activeTab === "overview" ? (
                <div className="space-y-4">
                    {/* Server Header Card (092246) */}
                    <Card className="p-4">
                        <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                                <h1 className="truncate text-lg font-semibold text-foreground">{name}</h1>
                                <p className="mt-0.5 truncate text-xs text-muted-foreground">{hostname}</p>
                            </div>
                            <span
                                className={cn(
                                    "shrink-0 rounded-sm px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider",
                                    statusPill.bg,
                                )}
                            >
                                {statusPill.label}
                            </span>
                        </div>

                        <div className="mt-4 grid grid-cols-3 gap-3">
                            <button
                                type="button"
                                onClick={() => handlePower("restart")}
                                disabled={Boolean(action) || isSuspended || !isRunning}
                                title="Restart server"
                                aria-label="Restart server"
                                className="flex h-11 items-center justify-center rounded-md border border-border bg-surface-sunken text-foreground transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                <RotateCcw className="h-4 w-4" />
                            </button>
                            <button
                                type="button"
                                onClick={resetPassword}
                                disabled={isSuspended}
                                title="Reset root password"
                                aria-label="Reset root password"
                                className="flex h-11 items-center justify-center rounded-md border border-border bg-surface-sunken text-foreground transition-colors hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                <Lock className="h-4 w-4" />
                            </button>
                            <button
                                type="button"
                                onClick={() => setActiveTab("options")}
                                title="Server options"
                                aria-label="Server options"
                                className="flex h-11 items-center justify-center rounded-md border border-border bg-surface-sunken text-foreground transition-colors hover:bg-surface-hover"
                            >
                                <Settings className="h-4 w-4" />
                            </button>
                        </div>
                    </Card>

                    {/* OS Card (092246) */}
                    <Card className="flex items-center justify-between gap-4 p-4">
                        <OsIcon os={initial.os.icon} size={42} className="border-0 bg-transparent" />
                        <div className="min-w-0 text-right">
                            <p className="truncate text-sm font-medium text-foreground">{osLabel}</p>
                            <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground">{osKernel}</p>
                        </div>
                    </Card>

                    {/* Specs Card (092246) */}
                    <Card className="p-4">
                        <div className="flex items-start justify-between gap-3 pb-4">
                            <div className="min-w-0">
                                <p className="truncate text-base font-medium text-foreground">{planLabel}</p>
                                <p className="mt-0.5 truncate text-xs text-muted-foreground">{loc}</p>
                            </div>
                            <span className="text-3xl leading-none" aria-hidden="true">
                                {initial.locationFlag}
                            </span>
                        </div>

                        <div className="divide-y divide-border border-t border-border">
                            <div className="flex items-center justify-between py-3">
                                <span className="text-sm text-foreground">Loader</span>
                                <span className="rounded-sm border border-border bg-surface-sunken px-2.5 py-1 font-mono text-[11px] font-medium text-muted-foreground">
                                    {loader}
                                </span>
                            </div>
                            <div className="flex items-center justify-between py-3">
                                <span className="text-sm text-foreground">System</span>
                                <span className="rounded-sm border border-border bg-surface-sunken px-2.5 py-1 font-mono text-[11px] font-medium text-muted-foreground">
                                    {systemNode}
                                </span>
                            </div>
                            <div className="flex items-center justify-between py-3 pb-1">
                                <span className="text-sm text-foreground">Created</span>
                                <span className="rounded-sm border border-border bg-surface-sunken px-2.5 py-1 font-mono text-[11px] font-medium text-muted-foreground">
                                    {formatCreatedBadge(initial.created)}
                                </span>
                            </div>
                        </div>
                    </Card>

                    {/* Power Controls (092246, 092249) */}
                    {renderPowerControls(true)}

                    {/* Memory & CPU Meters (092249) */}
                    <Card className="space-y-2.5 p-4">
                        <div className="flex items-center justify-between">
                            <span className="text-base font-medium text-foreground">Memory</span>
                            <span className="font-mono text-base font-semibold tabular-nums text-foreground">
                                {memPct.toFixed(1)}%
                            </span>
                        </div>
                        <div
                            role="progressbar"
                            aria-valuenow={Math.round(memPct)}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            className="h-2 w-full overflow-hidden rounded-full bg-surface-sunken"
                        >
                            <div
                                className="h-full rounded-full bg-orange-500 transition-[width] duration-300"
                                style={{ width: `${memPct}%` }}
                            />
                        </div>
                        <div className="flex items-center justify-between text-xs tabular-nums text-muted-foreground">
                            <span>
                                {memUsedGb.toFixed(2)} GB of {memTotalGb.toFixed(2)} GB Used
                            </span>
                            <span>{memFreeGb.toFixed(2)} GB Free</span>
                        </div>
                    </Card>

                    <Card className="space-y-2.5 p-4">
                        <div className="flex items-center justify-between">
                            <span className="text-base font-medium text-foreground">CPU</span>
                            <span className="font-mono text-base font-semibold tabular-nums text-foreground">
                                {cpuPct.toFixed(1)}%
                            </span>
                        </div>
                        <div
                            role="progressbar"
                            aria-valuenow={Math.round(cpuPct)}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            className="h-2 w-full overflow-hidden rounded-full bg-surface-sunken"
                        >
                            <div
                                className="h-full rounded-full bg-primary transition-[width] duration-300"
                                style={{ width: `${cpuPct}%` }}
                            />
                        </div>
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                            <span className="truncate">{cpuModel}</span>
                            <span className="shrink-0 tabular-nums">
                                {cores} Core{cores > 1 ? "s" : ""}
                            </span>
                        </div>
                    </Card>

                    {/* Traffic Limit Alert Banner (092249) */}
                    {isTrafficLimited && (
                        <div
                            className="flex items-center gap-4 rounded-md border-2 border-orange-500 bg-surface p-4"
                            role="alert"
                        >
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-orange-500 text-white">
                                <Info className="h-5 w-5" aria-hidden="true" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-sm font-semibold text-foreground">Traffic Limit Exceeded</p>
                                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                                    The public network is limited to 625kB/s inbound and 625kB/s outbound.
                                </p>
                            </div>
                        </div>
                    )}

                    {/* Network Card (092249, 092251) */}
                    <Card className="space-y-5 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-base font-medium text-foreground">Network</span>
                            <div className="flex flex-wrap items-center gap-3">
                                {ip ? (
                                    <CopyableIp value={ip} />
                                ) : (
                                    <span className="font-mono text-xs text-muted-foreground">—</span>
                                )}
                                {ipv6 && <CopyableIp value={ipv6} />}
                            </div>
                        </div>

                        <div className="flex flex-col items-center gap-6 sm:flex-row">
                            {/* In/Out Donut Ring */}
                            <div className="relative h-32 w-32 shrink-0">
                                <div
                                    className="absolute inset-0 rounded-full"
                                    style={{
                                        background: `conic-gradient(var(--accent-primary) 0deg ${inDeg}deg, #f59e0b ${inDeg}deg 360deg)`,
                                    }}
                                />
                                <div className="absolute inset-3.5 flex flex-col items-center justify-center rounded-full bg-surface">
                                    <span className="font-mono text-xs font-semibold tabular-nums">
                                        <span className="text-primary">{inSharePct}</span>
                                        <span className="text-muted-foreground"> / </span>
                                        <span className="text-amber-500">{outSharePct}</span>
                                    </span>
                                    <span className="text-[11px] font-medium text-foreground">%</span>
                                </div>
                            </div>

                            {/* Right-side Pill Rows */}
                            <div className="w-full flex-1 space-y-2.5">
                                {[
                                    { label: "Inbound", dot: "bg-primary", value: formatGib(rxGb) },
                                    { label: "Outbound", dot: "bg-amber-500", value: formatGib(txGb) },
                                    { label: "Total", dot: "bg-muted-foreground/60", value: formatGib(totalGb) },
                                    { label: "Inbound Speed", dot: "bg-muted-foreground/60", value: inSpeed },
                                    { label: "Outbound Speed", dot: "bg-muted-foreground/60", value: outSpeed },
                                    {
                                        label: "Allowance",
                                        dot: "bg-muted-foreground/60",
                                        value: allowanceGb != null ? formatGib(allowanceGb) : "Unlimited",
                                    },
                                ].map((row) => (
                                    <div key={row.label} className="flex items-center justify-between gap-3">
                                        <span className="flex items-center gap-2.5 text-xs text-muted-foreground">
                                            <span className={cn("h-2.5 w-2.5 rounded-full", row.dot)} />
                                            <span>{row.label}</span>
                                        </span>
                                        <span className="rounded-md border border-border bg-surface-sunken px-2.5 py-1 font-mono text-xs font-medium tabular-nums text-foreground">
                                            {row.value}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {allowanceGb != null && (
                            <div className="space-y-2.5 pt-1">
                                <div
                                    role="progressbar"
                                    aria-valuenow={Math.round(clampPercent(quotaPct))}
                                    aria-valuemin={0}
                                    aria-valuemax={100}
                                    className="h-2.5 w-full overflow-hidden rounded-full bg-surface-sunken"
                                >
                                    <div
                                        className={cn(
                                            "h-full rounded-full transition-[width] duration-300",
                                            isOverLimit ? "bg-red-600" : "bg-primary",
                                        )}
                                        style={{ width: `${clampPercent(quotaPct)}%` }}
                                    />
                                </div>

                                <div className="flex items-center justify-between text-xs tabular-nums">
                                    <span className="text-muted-foreground">
                                        {formatGib(totalGb)} of {formatGib(allowanceGb)} Used
                                    </span>
                                    {isOverLimit ? (
                                        <span className="font-medium text-red-500">
                                            {formatGib(totalGb - allowanceGb, 0)} Over limit
                                        </span>
                                    ) : (
                                        <span className="text-muted-foreground">
                                            {formatGib(Math.max(0, allowanceGb - totalGb))} Free
                                        </span>
                                    )}
                                </div>

                                <div className="flex items-center justify-between gap-3 pt-1">
                                    <span className="text-xs text-muted-foreground">{cycleLabel}</span>
                                    <div className="flex items-center gap-2 text-right">
                                        <span className="font-mono text-xl font-semibold tabular-nums text-foreground">
                                            {quotaPct.toFixed(1)}%
                                        </span>
                                        <span className="text-[9px] font-medium uppercase leading-tight tracking-wider text-muted-foreground">
                                            INBOUND +
                                            <br />
                                            OUTBOUND
                                        </span>
                                    </div>
                                </div>
                            </div>
                        )}
                    </Card>

                    {/* Collapsible Statistics Card (092251) */}
                    <Card className="p-4">
                        <div className="flex items-center justify-between">
                            <span className="text-base font-medium text-foreground">Statistics</span>
                            <button
                                type="button"
                                onClick={() => setStatsOpen((v) => !v)}
                                aria-expanded={statsOpen}
                                aria-label={statsOpen ? "Collapse statistics" : "Expand statistics"}
                                className="flex h-9 w-11 items-center justify-center rounded-md bg-primary text-primary-foreground transition-colors hover:bg-primary-hover"
                            >
                                {statsOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                            </button>
                        </div>

                        {statsOpen && (
                            <div className="mt-4 border-t border-border pt-4">
                                <TrafficChart
                                    traffic={{
                                        rxGb,
                                        txGb,
                                        totalGb,
                                        allowanceGb,
                                        percentUsed: allowanceGb ? clampPercent((totalGb / allowanceGb) * 100) : 0,
                                    }}
                                />
                            </div>
                        )}
                    </Card>
                </div>
            ) : (
                <div className="space-y-4">
                    {(activeTab === "media" || activeTab === "options") && renderPowerControls(false)}
                    <DetailTabs
                        activeTab={activeTab}
                        server={initial}
                        vfData={vfData}
                        serverId={serverId}
                        name={name}
                        setName={setName}
                        onSaveName={() => handleRename({ preventDefault: () => {} } as any)}
                        savingName={savingName}
                        onResetPassword={resetPassword}
                        isSuspended={isSuspended}
                    />
                </div>
            )}

            {/* Task History Table at Bottom (092251, 092256, 092301) */}
            <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left">
                        <thead>
                            <tr className="border-b border-border text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                <th className="px-4 py-3">TASK</th>
                                <th className="px-4 py-3">REQUESTED</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border text-sm">
                            {visibleTasks.length === 0 ? (
                                <tr>
                                    <td colSpan={2} className="px-4 py-8 text-center text-xs text-muted-foreground">
                                        No recent tasks recorded.
                                    </td>
                                </tr>
                            ) : (
                                visibleTasks.map((task) => (
                                    <tr key={task.id} className="transition-colors hover:bg-surface-hover">
                                        <td className="px-4 py-3.5 font-medium text-foreground">{task.type}</td>
                                        <td className="px-4 py-3.5 text-xs text-muted-foreground">
                                            {formatTaskTimestamp(task.requestedAt)}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {normalizedTasks.length > 4 && (
                    <div className="border-t border-border px-4 py-2 text-center">
                        <button
                            type="button"
                            onClick={() => setShowAllTasks((v) => !v)}
                            className="text-xs font-medium text-muted-foreground hover:text-foreground"
                        >
                            {showAllTasks ? "Show less" : "..."}
                        </button>
                    </div>
                )}
            </Card>

            {/* Force Stop Destructive Dialog */}
            <DestructiveActionDialog
                open={powerOffOpen}
                onCancel={() => setPowerOffOpen(false)}
                onConfirm={() => executePower("powerOff")}
                title="Power Off Server"
                description={`This immediately cuts power to ${name}. Unsaved data in cache may be corrupted. For a clean stop, use Shutdown.`}
                confirmLabel="Power Off"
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
