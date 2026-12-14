"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import {
    Play,
    RotateCcw,
    Square,
    PowerOff,
    Terminal,
    Lock,
    RefreshCw,
    HardDrive,
    Copy,
    Check,
    ShieldOff,
    CheckCircle2,
    Cpu,
    MemoryStick,
    Globe,
    Server as ServerIcon,
    Activity,
    Shield,
    Users,
    FileText,
    Settings,
} from "lucide-react";
import { Card } from "@/app/components/ui/card";
import { Button } from "@/app/components/ui/button";
import { StatusBadge } from "@/app/components/ui/badge";
import { Progress } from "@/app/components/ui/progress";
import { Input } from "@/app/components/ui/input";
import {
    Tabs,
    TabsContent,
    TabsList,
    TabsTrigger,
} from "@/app/components/ui/tabs";
import {
    ConfirmDialog,
    DestructiveActionDialog,
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/app/components/ui/dialog";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/app/components/ui/select";
import OsIcon from "@/app/components/client/OsIcon";
import {
    DetailCapabilities,
    DetailTab,
    DetailTabs,
    NormalizedTaskItem,
    TelemetryPoint,
} from "@/app/components/client/DetailTabs";
import { usePolling } from "@/app/hooks/usePolling";
import {
    ClientServer,
    resolveServerStatus,
    providerStateFromRaw,
    clampPercent,
    parseCpuPercent,
    parseMemoryMb,
    parseMemUsedMb,
    locationLabel,
} from "@/lib/clientserver";

interface ServerDetailContentProps {
    serverId: string;
    initial: ClientServer;
    providerType?: string | null;
    capabilities?: Partial<DetailCapabilities>;
}

type PowerAction = "boot" | "shutdown" | "powerOff" | "restart";

const VALID_TABS: DetailTab[] = [
    "general",
    "monitoring",
    "storage",
    "networking",
    "access",
    "logs",
    "settings",
];

const POWER_TOAST: Record<PowerAction, string> = {
    boot: "Start request queued",
    shutdown: "Stop request queued",
    powerOff: "Force stop request queued",
    restart: "Restart request queued",
};

const REBUILD_OS_TEMPLATES = [
    { id: "ubuntu-24.04", label: "Ubuntu 24.04 LTS" },
    { id: "ubuntu-22.04", label: "Ubuntu 22.04 LTS" },
    { id: "debian-12", label: "Debian 12 (Bookworm)" },
    { id: "almalinux-9", label: "AlmaLinux 9" },
    { id: "rocky-9", label: "Rocky Linux 9" },
];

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
            className="inline-flex items-center gap-1.5 font-mono text-xs tabular-nums text-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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

/**
 * Normalise a CPU core count from every shape the providers hand us:
 * `4`, `"4"`, `"4 Cores"`, `"4 vCPU"`, `"8 Cores / 16 Threads"` or
 * `{ cores: 4 }`. The previous implementation only matched the literal
 * word "core", so the already-normalised numeric `cpuCores` (e.g. `4`)
 * never matched and every instance rendered the fallback of 1.
 */
function parseCpuCoresSafe(raw: unknown, fallback: number): number {
    const direct = Number(raw);
    if (Number.isFinite(direct) && direct > 0) return Math.round(direct);

    if (raw && typeof raw === "object") {
        const obj = raw as Record<string, unknown>;
        return parseCpuCoresSafe(
            obj.cores ?? obj.coreCount ?? obj.vcpu ?? obj.count ?? obj.cpu_count,
            fallback,
        );
    }

    const match = String(raw ?? "").match(/(\d+)\s*(?:v?cpu|cores?)/i);
    if (match) {
        const parsed = parseInt(match[1], 10);
        if (parsed > 0) return parsed;
    }
    return fallback;
}

/**
 * Providers report memory usage either as an absolute amount (`"1.5 GB"`,
 * `"512 MB"`, `4096`) or as a percentage of the plan (`"12 %"`). Convert
 * both to megabytes so the card never renders `12 MB` for `12 %`.
 */
function resolveMemoryUsedMb(raw: unknown, totalMb: number): number {
    if (raw == null || raw === "") return 0;
    const str = String(raw).toUpperCase();
    const num = parseFloat(str);
    if (!Number.isFinite(num) || num < 0) return 0;
    if (str.includes("%")) return totalMb > 0 ? Math.round((num / 100) * totalMb) : 0;
    return parseMemUsedMb(str);
}

function formatTimeLabel(date: Date): string {
    return date.toLocaleTimeString("en-US", {
        hour12: false,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
    });
}

export default function ServerDetailContent({
    serverId,
    initial,
    providerType,
    capabilities,
}: ServerDetailContentProps) {
    const [vfData, setVfData] = useState<Record<string, any> | null>(initial.vfDetails);
    const [name, setName] = useState(initial.name);
    const [hostname, setHostname] = useState(
        initial.vfDetails?.hostname || initial.hostname || initial.name,
    );
    const [savingSettings, setSavingSettings] = useState(false);
    const [activeTab, setActiveTab] = useState<DetailTab>("general");

    // Power & lifecycle dialogs
    const [action, setAction] = useState<PowerAction | null>(null);
    const [powerOffOpen, setPowerOffOpen] = useState(false);
    const [passwordOpen, setPasswordOpen] = useState(false);
    const [resettingPassword, setResettingPassword] = useState(false);
    const [passwordDispatched, setPasswordDispatched] = useState(false);

    // Rebuild OS dialog
    const [rebuildOpen, setRebuildOpen] = useState(false);
    const [rebuildOsId, setRebuildOsId] = useState(REBUILD_OS_TEMPLATES[0].id);
    const [rebuildHostname, setRebuildHostname] = useState("");
    const [rebuildPassword, setRebuildPassword] = useState("");
    const [rebuilding, setRebuilding] = useState(false);

    // Logs pause toggle
    const [logsPaused, setLogsPaused] = useState(false);

    // Sync activeTab with ?tab= URL query param
    useEffect(() => {
        const readTabFromUrl = () => {
            const params = new URLSearchParams(window.location.search);
            const raw = params.get("tab") as DetailTab | null;
            if (raw && VALID_TABS.includes(raw)) {
                setActiveTab(raw);
            }
        };
        readTabFromUrl();
        window.addEventListener("popstate", readTabFromUrl);
        return () => window.removeEventListener("popstate", readTabFromUrl);
    }, []);

    const handleTabChange = (value: string) => {
        const nextTab = (VALID_TABS.includes(value as DetailTab) ? value : "general") as DetailTab;
        setActiveTab(nextTab);
        try {
            const url = new URL(window.location.href);
            url.searchParams.set("tab", nextTab);
            window.history.replaceState(null, "", url.toString());
        } catch {
            // ignore URL errors
        }
    };

    const resolvedProvider = providerType || initial.providerType || "provider_a";
    const caps: DetailCapabilities = {
        rebuild: capabilities?.rebuild ?? (vfData?.capabilities?.rebuild ?? resolvedProvider !== "manual"),
        backups: capabilities?.backups ?? (vfData?.capabilities?.backups ?? resolvedProvider !== "manual"),
        vnc: capabilities?.vnc ?? (vfData?.capabilities?.vnc ?? resolvedProvider !== "manual"),
        resetPassword: capabilities?.resetPassword ?? (vfData?.capabilities?.resetPassword ?? resolvedProvider !== "manual"),
    };

    const { data: polled, refresh } = usePolling(
        async () => {
            const res = await axios.get<Record<string, any>>(`/api/vps/${serverId}/stats`);
            return res.data;
        },
        5000,
        true,
    );

    const { data: tasksData } = usePolling<Record<string, any>[]>(
        async () => {
            try {
                const res = await axios.get<Record<string, any>[]>(`/api/vps/${serverId}/tasks`);
                return res.data;
            } catch {
                return [];
            }
        },
        10000,
        !logsPaused,
    );

    useEffect(() => {
        if (polled) setVfData(polled);
    }, [polled]);

    const rawStatus = resolveServerStatus({
        providerType: resolvedProvider,
        state: providerStateFromRaw(vfData),
        cachedStatus: initial.status,
        suspended: initial.suspended,
    }).label;

    const isRunning = rawStatus === "RUNNING";
    const isSuspended = initial.suspended || rawStatus === "SUSPENDED";
    const statusTone =
        rawStatus === "RUNNING"
            ? "running"
            : rawStatus === "STOPPED" || rawStatus === "OFFLINE"
              ? "stopped"
              : rawStatus === "SUSPENDED"
                ? "suspended"
                : "pending";

    // Telemetry parsing. Providers expose live usage on `state`
    // (VirtFusion: `state.cpu` = "3.2 %", `state.memory` = "1.2 GB" or "12 %").
    // `stats` is kept as a secondary shape for upstreams that do use it.
    const liveState = (vfData?.state as Record<string, any> | undefined) || {};
    const liveStats = (vfData?.stats as Record<string, any> | undefined) || {};
    const cpuPct = clampPercent(
        parseCpuPercent(liveState.cpu ?? liveStats.cpu ?? vfData?.cpuUsage),
    );
    const memTotalMb = parseMemoryMb(vfData?.memory ?? initial.memoryTotalMb);
    const memUsedMb = resolveMemoryUsedMb(
        liveState.memory ?? liveStats.memory ?? vfData?.memoryUsed,
        memTotalMb,
    );
    const memPct = memTotalMb > 0 ? clampPercent((memUsedMb / memTotalMb) * 100) : 0;
    const memTotalGb = memTotalMb / 1024;
    const memUsedGb = memUsedMb / 1024;

    const parsedCapacity = parseInt(String(initial.capacity || "0"), 10) || 0;
    const diskTotalGb = Math.max(0, Math.round(Number((initial as any).storageTotalGb ?? parsedCapacity)));

    const rxBytes = Number(vfData?.state?.network?.primary?.traffic?.rx || 0);
    const txBytes = Number(vfData?.state?.network?.primary?.traffic?.tx || 0);

    // Telemetry time-series for Monitoring AreaCharts
    const prevNetRef = useRef<{ rx: number; tx: number; ts: number }>({
        rx: rxBytes,
        tx: txBytes,
        ts: Date.now(),
    });
    const [telemetry, setTelemetry] = useState<TelemetryPoint[]>(() => [
        {
            time: formatTimeLabel(new Date()),
            cpuPct,
            memPct,
            memUsedMb,
            netRxMbps: 0,
            netTxMbps: 0,
            diskReadKbs: Number(liveStats.diskReadKbs || 0),
            diskWriteKbs: Number(liveStats.diskWriteKbs || 0),
        },
    ]);

    useEffect(() => {
        if (!polled) return;
        const now = Date.now();
        const elapsedSec = Math.max(1, (now - prevNetRef.current.ts) / 1000);
        const pState = (polled?.state as Record<string, any> | undefined) || {};
        const pStats = (polled?.stats as Record<string, any> | undefined) || {};
        const pCpu = clampPercent(
            parseCpuPercent(pState.cpu ?? pStats.cpu ?? polled?.cpuUsage),
        );
        const pMemTotal = parseMemoryMb(polled?.memory ?? initial.memoryTotalMb);
        const pMemUsed = resolveMemoryUsedMb(
            pState.memory ?? pStats.memory ?? polled?.memoryUsed,
            pMemTotal,
        );
        const pMemPct = pMemTotal > 0 ? clampPercent((pMemUsed / pMemTotal) * 100) : 0;

        const nextRx = Number(polled?.state?.network?.primary?.traffic?.rx || 0);
        const nextTx = Number(polled?.state?.network?.primary?.traffic?.tx || 0);
        const netRxMbps = Math.max(0, Number((((nextRx - prevNetRef.current.rx) / elapsedSec) / (1024 * 1024)).toFixed(2)));
        const netTxMbps = Math.max(0, Number((((nextTx - prevNetRef.current.tx) / elapsedSec) / (1024 * 1024)).toFixed(2)));
        prevNetRef.current = { rx: nextRx, tx: nextTx, ts: now };

        const point: TelemetryPoint = {
            time: formatTimeLabel(new Date(now)),
            cpuPct: pCpu,
            memPct: pMemPct,
            memUsedMb: pMemUsed,
            netRxMbps,
            netTxMbps,
            diskReadKbs: Number(pStats.diskReadKbs ?? liveStats.diskReadKbs ?? 0),
            diskWriteKbs: Number(pStats.diskWriteKbs ?? liveStats.diskWriteKbs ?? 0),
        };
        setTelemetry((prev) => [...prev.slice(-23), point]);
    }, [polled, initial.memoryTotalMb, liveStats.diskReadKbs, liveStats.diskWriteKbs]);

    const ip =
        initial.ip ||
        (Array.isArray(vfData?.ips) ? vfData?.ips[0] : "") ||
        vfData?.network?.primary?.ipv4?.[0]?.address ||
        "";
    const ipv6 = vfData?.network?.primary?.ipv6?.[0]?.address || vfData?.ipv6 || "";
    const loc = locationLabel(initial.location);
    const cores = parseCpuCoresSafe(
        initial.cpuCores > 0 ? initial.cpuCores : vfData?.cpu,
        1,
    );
    const rawCpu = vfData?.cpu;
    const cpuModel =
        (rawCpu && typeof rawCpu === "object"
            ? String(
                  (rawCpu as Record<string, unknown>).model ??
                      (rawCpu as Record<string, unknown>).name ??
                      "",
              ).trim()
            : "") ||
        String(vfData?.host?.cpu ?? vfData?.cpuModel ?? "").trim() ||
        null;
    const osLabel = vfData?.os?.name || vfData?.osName || initial.os.label;
    const osKernel = vfData?.os?.kernel || vfData?.kernel || "Linux";
    const loader =
        (vfData?.uefi ?? initial.vfDetails?.uefi) !== undefined
            ? (vfData?.uefi ?? initial.vfDetails?.uefi)
                ? "UEFI"
                : "BIOS"
            : "BIOS";
    const systemNode =
        vfData?.node?.name ||
        vfData?.hypervisor?.name ||
        vfData?.nodeName ||
        vfData?.hypervisorHostname ||
        null;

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

    const handlePower = async (pAction: PowerAction) => {
        if (pAction === "powerOff") {
            setPowerOffOpen(true);
            return;
        }
        await executePower(pAction);
    };

    const handleSaveSettings = async () => {
        if (!name.trim()) {
            toast.error("Display name cannot be empty");
            return;
        }
        setSavingSettings(true);
        try {
            await axios.patch(`/api/vps/${serverId}/settings`, {
                name: name.trim(),
                hostname: hostname.trim() || undefined,
            });
            toast.success("Server settings updated");
        } catch (e) {
            toast.error(extractErrorMessage(e));
        } finally {
            setSavingSettings(false);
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

    const handleRebuild = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!rebuildOsId.trim()) {
            toast.error("Select an OS template");
            return;
        }
        setRebuilding(true);
        try {
            await axios.post(`/api/vps/${serverId}/rebuild`, {
                osId: rebuildOsId.trim(),
                hostname: rebuildHostname.trim() || undefined,
                password: rebuildPassword.trim() || undefined,
            });
            toast.success("OS rebuild initiated", {
                description: "Reinstallation is in progress.",
            });
            setRebuildOpen(false);
            setRebuildPassword("");
            setTimeout(() => refresh(), 1500);
        } catch (err) {
            toast.error(extractErrorMessage(err));
        } finally {
            setRebuilding(false);
        }
    };

    const normalizedTasks: NormalizedTaskItem[] = useMemo(() => {
        return (tasksData ?? []).map((t: any, idx: number) => {
            const rawAction = String(t.action || t.type || t.name || t.reference || "Server operation");
            const formattedType = rawAction.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
            const startedIso = t.started || t.startedAt || t.createdAt || t.created || null;
            const status = String(t.status || (t.completed ? "complete" : "complete")).toLowerCase();
            return {
                id: String(t.id || t.reference || `task-${idx}-${startedIso || idx}`),
                type: formattedType,
                status,
                requestedAt: startedIso,
                durationSeconds: typeof t.durationSeconds === "number" ? t.durationSeconds : null,
            };
        });
    }, [tasksData]);

    return (
        <div className="mx-auto max-w-6xl space-y-5 pb-16">
            {/* Dokploy Outer / Inner Framing */}
            <div className="rounded-xl border border-border bg-sidebar p-1.5 sm:p-2.5">
                <div className="space-y-5 rounded-xl bg-background p-4 shadow-sm sm:p-5">
                    {/* Server Header */}
                    <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-center gap-3 min-w-0">
                            <OsIcon os={initial.os.icon} size={36} />
                            <div className="min-w-0">
                                <div className="flex items-center gap-2.5">
                                    <h1 className="truncate text-xl font-semibold tracking-tight text-foreground">
                                        {name}
                                    </h1>
                                    <StatusBadge label={rawStatus} tone={statusTone} pulse={isRunning} />
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                                    <span className="truncate font-mono">{hostname}</span>
                                    {ip && (
                                        <>
                                            <span aria-hidden="true">·</span>
                                            <CopyableIp value={ip} />
                                        </>
                                    )}
                                    <span aria-hidden="true">·</span>
                                    <span>
                                        {initial.locationFlag} {loc}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Suspended Alert Banner */}
                    {isSuspended && (
                        <div
                            className="flex items-center gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-xs"
                            role="alert"
                        >
                            <ShieldOff className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
                            <div>
                                <p className="font-semibold text-foreground">Server Suspended</p>
                                <p className="mt-0.5 text-muted-foreground">
                                    This node is inactive. Control operations and network access are suspended.
                                </p>
                            </div>
                        </div>
                    )}

                    {/* Dokploy-style Horizontal Tabs synced to ?tab= */}
                    <Tabs value={activeTab} onValueChange={handleTabChange}>
                        <div className="overflow-x-auto pb-1">
                            <TabsList className="w-max min-w-full justify-start sm:w-fit">
                                <TabsTrigger value="general">
                                    <ServerIcon className="h-3.5 w-3.5" /> General
                                </TabsTrigger>
                                <TabsTrigger value="monitoring">
                                    <Activity className="h-3.5 w-3.5" /> Monitoring
                                </TabsTrigger>
                                <TabsTrigger value="storage">
                                    <HardDrive className="h-3.5 w-3.5" /> Storage
                                </TabsTrigger>
                                <TabsTrigger value="networking">
                                    <Globe className="h-3.5 w-3.5" /> Networking
                                </TabsTrigger>
                                <TabsTrigger value="access">
                                    <Users className="h-3.5 w-3.5" /> Access
                                </TabsTrigger>
                                <TabsTrigger value="logs">
                                    <FileText className="h-3.5 w-3.5" /> Logs
                                </TabsTrigger>
                                <TabsTrigger value="settings">
                                    <Settings className="h-3.5 w-3.5" /> Settings
                                </TabsTrigger>
                            </TabsList>
                        </div>

                        <TabsContent value="general" className="mt-4 space-y-5">
                            {/* Power & Lifecycle Toolbar */}
                            <Card className="p-4">
                                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                    <div>
                                        <h2 className="text-sm font-semibold text-foreground">Power &amp; Lifecycle</h2>
                                        <p className="text-xs text-muted-foreground">
                                            Manage power state, console access, and OS provisioning
                                        </p>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Button
                                            size="sm"
                                            variant="success"
                                            disabled={Boolean(action) || isSuspended || isRunning}
                                            loading={action === "boot"}
                                            onClick={() => handlePower("boot")}
                                        >
                                            <Play className="h-3.5 w-3.5" /> Start
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="secondary"
                                            disabled={Boolean(action) || isSuspended || !isRunning}
                                            loading={action === "restart"}
                                            onClick={() => handlePower("restart")}
                                        >
                                            <RotateCcw className="h-3.5 w-3.5" /> Restart
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="secondary"
                                            disabled={Boolean(action) || isSuspended || !isRunning}
                                            loading={action === "shutdown"}
                                            onClick={() => handlePower("shutdown")}
                                        >
                                            <Square className="h-3.5 w-3.5" /> Stop
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="destructive"
                                            disabled={Boolean(action) || isSuspended || !isRunning}
                                            loading={action === "powerOff"}
                                            onClick={() => handlePower("powerOff")}
                                        >
                                            <PowerOff className="h-3.5 w-3.5" /> Force Stop
                                        </Button>
                                        <a
                                            href={`/api/vps/${serverId}/vnc`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            aria-disabled={isSuspended}
                                            className={
                                                isSuspended
                                                    ? "pointer-events-none inline-flex h-8 items-center gap-1.5 rounded-sm border border-border-strong bg-surface-elevated px-2.5 text-xs font-medium text-foreground opacity-50"
                                                    : "inline-flex h-8 items-center gap-1.5 rounded-sm border border-border-strong bg-surface-elevated px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-hover"
                                            }
                                        >
                                            <Terminal className="h-3.5 w-3.5" /> Open VNC Console
                                        </a>
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            disabled={isSuspended || resettingPassword}
                                            onClick={resetPassword}
                                        >
                                            <Lock className="h-3.5 w-3.5" /> Reset Password
                                        </Button>
                                        {caps.rebuild && (
                                            <Button
                                                size="sm"
                                                variant="destructive"
                                                disabled={Boolean(action) || isSuspended}
                                                onClick={() => setRebuildOpen(true)}
                                            >
                                                <RefreshCw className="h-3.5 w-3.5" /> Rebuild OS
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            </Card>

                            {/* Inset Spec Well */}
                            <div className="rounded-xl border border-border bg-surface-sunken p-4 sm:p-5 space-y-5">
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                                    <div className="rounded-lg border border-border bg-background p-3.5">
                                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                                            <span className="flex items-center gap-1.5">
                                                <Cpu className="h-3.5 w-3.5 text-primary" /> CPU
                                            </span>
                                            <span className="font-mono font-semibold tabular-nums text-foreground">
                                                {cpuPct.toFixed(1)}%
                                            </span>
                                        </div>
                                        <Progress value={cpuPct} className="mt-2.5 h-1.5" />
                                        <p className="mt-2 truncate text-xs text-muted-foreground">
                                            {cores} vCPU
                                            {cpuModel ? ` · ${cpuModel}` : ""}
                                        </p>
                                    </div>

                                    <div className="rounded-lg border border-border bg-background p-3.5">
                                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                                            <span className="flex items-center gap-1.5">
                                                <MemoryStick className="h-3.5 w-3.5 text-amber-500" /> Memory
                                            </span>
                                            <span className="font-mono font-semibold tabular-nums text-foreground">
                                                {memPct.toFixed(1)}%
                                            </span>
                                        </div>
                                        <Progress value={memPct} className="mt-2.5 h-1.5" indicatorClassName="bg-amber-500" />
                                        <p className="mt-2 font-mono text-xs tabular-nums text-muted-foreground">
                                            {memUsedGb.toFixed(2)} / {memTotalGb.toFixed(2)} GB
                                        </p>
                                    </div>

                                    <div className="rounded-lg border border-border bg-background p-3.5">
                                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                                            <span className="flex items-center gap-1.5">
                                                <HardDrive className="h-3.5 w-3.5 text-emerald-500" /> Storage
                                            </span>
                                            <span className="font-mono font-semibold tabular-nums text-foreground">
                                                {diskTotalGb > 0 ? `${diskTotalGb} GB` : initial.capacity || "—"}
                                            </span>
                                        </div>
                                        <p className="mt-5 truncate text-xs text-muted-foreground">
                                            Primary NVMe / Block Disk
                                        </p>
                                    </div>

                                    <div className="rounded-lg border border-border bg-background p-3.5">
                                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                                            <span className="flex items-center gap-1.5">
                                                <Shield className="h-3.5 w-3.5 text-primary" /> OS Image
                                            </span>
                                        </div>
                                        <p className="mt-2 truncate text-sm font-medium text-foreground">{osLabel}</p>
                                        <p className="mt-1 truncate font-mono text-xs text-muted-foreground">{osKernel}</p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 gap-x-8 divide-y divide-border rounded-lg border border-border bg-background px-4 md:grid-cols-2 md:divide-y-0">
                                    <div className="divide-y divide-border">
                                        <div className="flex items-center justify-between py-2.5 text-xs">
                                            <span className="text-muted-foreground">Primary IPv4</span>
                                            {ip ? <CopyableIp value={ip} /> : <span className="font-mono text-subtle-foreground">—</span>}
                                        </div>
                                        <div className="flex items-center justify-between py-2.5 text-xs">
                                            <span className="text-muted-foreground">Primary IPv6</span>
                                            {ipv6 ? <CopyableIp value={ipv6} /> : <span className="font-mono text-subtle-foreground">—</span>}
                                        </div>
                                        <div className="flex items-center justify-between py-2.5 text-xs">
                                            <span className="text-muted-foreground">Location</span>
                                            <span className="font-medium text-foreground">
                                                {initial.locationFlag} {loc}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="divide-y divide-border border-t border-border md:border-t-0">
                                        <div className="flex items-center justify-between py-2.5 text-xs">
                                            <span className="text-muted-foreground">Boot Loader</span>
                                            <span className="font-mono font-medium text-foreground">{loader}</span>
                                        </div>
                                        <div className="flex items-center justify-between py-2.5 text-xs">
                                            <span className="text-muted-foreground">Compute Node</span>
                                            <span className="font-mono font-medium text-foreground">{systemNode || "—"}</span>
                                        </div>
                                        <div className="flex items-center justify-between py-2.5 text-xs">
                                            <span className="text-muted-foreground">Provisioned</span>
                                            <span className="font-mono font-medium text-foreground">
                                                {initial.created ? new Date(initial.created).toLocaleDateString() : "—"}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </TabsContent>

                        {activeTab !== "general" && (
                            <TabsContent value={activeTab} className="mt-4">
                                <DetailTabs
                                    activeTab={activeTab}
                                    server={initial}
                                    vfData={vfData}
                                    serverId={serverId}
                                    caps={caps}
                                    name={name}
                                    setName={setName}
                                    hostname={hostname}
                                    setHostname={setHostname}
                                    onSaveSettings={handleSaveSettings}
                                    savingSettings={savingSettings}
                                    isSuspended={isSuspended}
                                    telemetry={telemetry}
                                    cpuPct={cpuPct}
                                    memPct={memPct}
                                    memUsedGb={memUsedGb}
                                    memTotalGb={memTotalGb}
                                    diskTotalGb={diskTotalGb}
                                    tasks={normalizedTasks}
                                    logsPaused={logsPaused}
                                    onToggleLogsPaused={() => setLogsPaused((p) => !p)}
                                />
                            </TabsContent>
                        )}
                    </Tabs>
                </div>
            </div>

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

            {/* Rebuild OS Dialog (wired to POST /api/vps/[id]/rebuild) */}
            <Dialog open={rebuildOpen} onOpenChange={setRebuildOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Rebuild Operating System</DialogTitle>
                        <DialogDescription>
                            Reinstalling {name} will wipe the primary disk and deploy a fresh OS image. All existing data will be permanently lost.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleRebuild} className="space-y-4">
                        <div className="space-y-1.5">
                            <label className="block text-xs font-medium text-muted-foreground">OS Template</label>
                            <Select value={rebuildOsId} onValueChange={setRebuildOsId}>
                                <SelectTrigger className="w-full">
                                    <SelectValue placeholder="Select OS template" />
                                </SelectTrigger>
                                <SelectContent>
                                    {REBUILD_OS_TEMPLATES.map((tpl) => (
                                        <SelectItem key={tpl.id} value={tpl.id}>
                                            {tpl.label}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-1.5">
                            <label className="block text-xs font-medium text-muted-foreground">
                                Hostname (optional)
                            </label>
                            <Input
                                value={rebuildHostname}
                                onChange={(e) => setRebuildHostname(e.target.value)}
                                placeholder={hostname}
                            />
                        </div>
                        <div className="space-y-1.5">
                            <label className="block text-xs font-medium text-muted-foreground">
                                Root Password (optional, min 8 chars)
                            </label>
                            <Input
                                type="password"
                                value={rebuildPassword}
                                onChange={(e) => setRebuildPassword(e.target.value)}
                                placeholder="Leave blank for auto-generated"
                            />
                        </div>
                        <DialogFooter>
                            <Button type="button" variant="secondary" onClick={() => setRebuildOpen(false)}>
                                Cancel
                            </Button>
                            <Button type="submit" variant="destructive" loading={rebuilding}>
                                Rebuild OS
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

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
