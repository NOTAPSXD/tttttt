"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import {
    Play, ArrowDownToLine, ArrowUpFromLine,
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
import { Switch } from "@/app/components/ui/switch";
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
    parseMemoryMb,
    parseMemUsedMb,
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

function formatTimeLabel(date: Date): string {
    return date.toLocaleTimeString("en-US", {
        hour12: false,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
    });
}

interface LiveSnapshot {
    cpuPct: number | null;
    memPct: number | null;
    memUsedMb: number | null;
    memTotalMb: number;
    trafficRxBytes: number | null;
    trafficTxBytes: number | null;
    trafficTotalBytes: number | null;
}

function parsePercentOrNull(value: unknown): number | null {
    if (value == null || value === "" || typeof value === "boolean") return null;
    const parsed = parseFloat(String(value).replace("%", "").trim());
    return Number.isFinite(parsed) ? clampPercent(parsed) : null;
}

function parseNonNegativeNumber(value: unknown): number | null {
    if (value == null || value === "" || typeof value === "boolean") return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function firstPresent(...values: unknown[]): unknown {
    return values.find((value) => value != null && value !== "");
}

function parseMemorySnapshot(
    raw: unknown,
    totalMb: number,
): { usedMb: number | null; pct: number | null } {
    if (raw == null || raw === "" || typeof raw === "boolean") return { usedMb: null, pct: null };
    const str = String(raw).toUpperCase();
    const num = parseFloat(str);
    if (!Number.isFinite(num) || num < 0) return { usedMb: null, pct: null };

    if (str.includes("%")) {
        const pct = clampPercent(num);
        return {
            pct,
            usedMb: totalMb > 0 ? Math.round((pct / 100) * totalMb) : null,
        };
    }

    const usedMb = parseMemUsedMb(str);
    return {
        usedMb,
        pct: totalMb > 0 ? clampPercent((usedMb / totalMb) * 100) : null,
    };
}

/**
 * The single derivation for live metrics. Header numbers and chart points
 * both come from this snapshot, so they can never disagree. Missing or
 * unparseable provider values stay null ("not reported") instead of being
 * coerced to a genuine-looking 0.
 */
function snapshotFromPayload(
    payload: Record<string, any> | null | undefined,
    fallbackTotalMb: number,
): LiveSnapshot {
    const state = (payload?.state as Record<string, any> | undefined) || {};
    const stats = (payload?.stats as Record<string, any> | undefined) || {};

    const parsedTotal = parseMemoryMb(payload?.memory);
    const memTotalMb = parsedTotal > 0 ? parsedTotal : Math.max(0, fallbackTotalMb || 0);

    const cpuPct = state.cpuAvailable === false
        ? null
        : parsePercentOrNull(firstPresent(state.cpu, state.cpuPct, stats.cpu, stats.cpuPct, payload?.cpuUsage, payload?.cpuPct));

    let memory = { usedMb: null as number | null, pct: null as number | null };
    if (state.memAvailable !== false) {
        memory = parseMemorySnapshot(
            firstPresent(state.memory, state.memUsedMb, stats.memory, stats.memUsedMb, payload?.memoryUsed, payload?.memUsedMb),
            memTotalMb,
        );
        if (memory.usedMb == null && memory.pct == null) {
            const pct = parsePercentOrNull(firstPresent(state.memPct, stats.memPct, payload?.memPct));
            if (pct != null) {
                memory = {
                    pct,
                    usedMb: memTotalMb > 0 ? Math.round((pct / 100) * memTotalMb) : null,
                };
            }
        }
    }

    const traffic = state.trafficAvailable === false
        ? null
        : state.network?.primary?.traffic || payload?.traffic;
    const trafficRxBytes = parseNonNegativeNumber(traffic?.rx);
    const trafficTxBytes = parseNonNegativeNumber(traffic?.tx);
    const trafficTotalBytes = parseNonNegativeNumber(traffic?.total)
        ?? (trafficRxBytes != null && trafficTxBytes != null ? trafficRxBytes + trafficTxBytes : null);

    return {
        cpuPct,
        memPct: memory.pct,
        memUsedMb: memory.usedMb,
        memTotalMb,
        trafficRxBytes,
        trafficTxBytes,
        trafficTotalBytes,
    };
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
    const [fallbackPassword, setFallbackPassword] = useState<string | null>(null);
    const [passwordDispatched, setPasswordDispatched] = useState(false);

    // Rebuild OS dialog
    const [rebuildOpen, setRebuildOpen] = useState(false);
    const [rebuildOsId, setRebuildOsId] = useState(REBUILD_OS_TEMPLATES[0].id);
    const [rebuildHostname, setRebuildHostname] = useState("");
    const [rebuildPassword, setRebuildPassword] = useState("");
    const [rebuilding, setRebuilding] = useState(false);

    // Logs pause toggle
    const [live,setLive] = useState(true);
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

    const { data: polled, error: metricsError, lastUpdated: metricsUpdatedAt, refresh } = usePolling(
        async () => {
            const res = await axios.get<Record<string, any>>("/api/vps/"+serverId+"/stats").catch(error=>{
                if (axios.isAxiosError(error) && error.response?.status===404) window.location.replace("/client/servers");
                throw error;
            });
            return res.data;
        },
        5000,
        live,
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

    const parsedCapacity = parseInt(String(initial.capacity || "0"), 10) || 0;
    const diskTotalGb = Math.max(0, Math.round(Number((initial as any).storageTotalGb ?? parsedCapacity)));

    // Total RAM can come from the current payload; live usage below comes
    // exclusively from the latest telemetry sample that also feeds the charts.
    const currentSnapshot = useMemo(
        () => snapshotFromPayload(vfData, initial.memoryTotalMb),
        [vfData, initial.memoryTotalMb],
    );
    const memTotalMb = currentSnapshot.memTotalMb;
    const memTotalGb = memTotalMb / 1024;

    // Telemetry time-series for Monitoring AreaCharts. Seeded in an effect
    // (never during render) so server and client first paint agree.
    const initialSnapshotRef = useRef<LiveSnapshot>(
        snapshotFromPayload(initial.vfDetails, initial.memoryTotalMb),
    );
    const prevNetRef = useRef<{ rx: number | null; tx: number | null; ts: number | null }>({
        rx: null,
        tx: null,
        ts: null,
    });
    const seededRef = useRef(false);
    const lastPolledRef = useRef<Record<string, any> | null>(null);
    const [telemetry, setTelemetry] = useState<TelemetryPoint[]>([]);

    const buildPoint = (
        snapshot: LiveSnapshot,
        timestamp: number,
        netRxMiBps: number | null,
        netTxMiBps: number | null,
    ): TelemetryPoint => ({
        timestamp,
        time: formatTimeLabel(new Date(timestamp)),
        cpuPct: snapshot.cpuPct,
        memPct: snapshot.memPct,
        memUsedMb: snapshot.memUsedMb,
        netRxMiBps,
        netTxMiBps,
    });

    useEffect(() => {
        if (seededRef.current) return;
        seededRef.current = true;
        const now = Date.now();
        const snapshot = initialSnapshotRef.current;
        prevNetRef.current = {
            rx: snapshot.trafficRxBytes,
            tx: snapshot.trafficTxBytes,
            ts: null,
        };
        setTelemetry([buildPoint(snapshot, now, null, null)]);
        // Seed once from the server-rendered payload.
    }, []);

    useEffect(() => {
        if (!polled || lastPolledRef.current === polled) return;
        lastPolledRef.current = polled;

        const now = Date.now();
        const snapshot = snapshotFromPayload(polled, initial.memoryTotalMb);
        const prev = prevNetRef.current;
        const elapsedSec = prev.ts != null && now - prev.ts < 30000 ? (now - prev.ts) / 1000 : 0;

        const rate = (
            next: number | null,
            previous: number | null,
        ): number | null => {
            if (next == null || previous == null || elapsedSec <= 0) return null;
            const delta = next - previous;
            // Counter reset/reboot: no trustworthy average for this interval.
            if (delta < 0) return null;
            return Number(((delta / elapsedSec) / (1024 * 1024)).toFixed(2));
        };

        const netRxMiBps = rate(snapshot.trafficRxBytes, prev.rx);
        const netTxMiBps = rate(snapshot.trafficTxBytes, prev.tx);

        if (snapshot.trafficRxBytes != null || snapshot.trafficTxBytes != null) {
            prevNetRef.current = {
                rx: snapshot.trafficRxBytes,
                tx: snapshot.trafficTxBytes,
                ts: now,
            };
        }

        const point = buildPoint(snapshot, now, netRxMiBps, netTxMiBps);
        setTelemetry((prevPoints) => [...prevPoints.slice(-35), point]);
    }, [polled, initial.memoryTotalMb]);

    // Single source of truth: headers read the same latest sample as the charts.
    const latestTelemetry = telemetry[telemetry.length - 1];
    const cpuPct = latestTelemetry?.cpuPct ?? null;
    const memPct = latestTelemetry?.memPct ?? null;
    const memUsedMb = latestTelemetry?.memUsedMb ?? null;
    const memUsedGb = memUsedMb == null ? null : memUsedMb / 1024;

    const ip =
        initial.ip ||
        (Array.isArray(vfData?.ips) ? vfData?.ips[0] : "") ||
        vfData?.network?.primary?.ipv4?.[0]?.address ||
        "";
    const ipv6 = vfData?.network?.primary?.ipv6?.[0]?.address || vfData?.ipv6 || "";
    const loc = initial.location || "Not reported";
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
    const osKernel = vfData?.os?.kernel || vfData?.kernel || null;
    const loader = vfData?.uefi == null ? '—' : vfData.uefi ? 'UEFI' : 'BIOS';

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
        if (!window.confirm("Reset the root password for " + name + "? The current password may stop working.")) return;
        setFallbackPassword(null);
        setResettingPassword(true);
        setPasswordDispatched(false);
        setPasswordOpen(true);
        try {
            const {data} = await axios.post("/api/vps/" + serverId + "/reset-password");
            setFallbackPassword(data.expectedPassword ?? null);
            setPasswordDispatched(true);
            toast.success("Password reset requested");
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
        <div className="server-workspace min-w-0 space-y-5 pb-12">
            {/* Dokploy Outer / Inner Framing */}
            <div className="min-w-0">
                <div className="space-y-5">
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
                                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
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

                    {/* Live metrics freshness */}
                    {metricsError && (
                        <div
                            className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-xs"
                            role="alert"
                        >
                            <Activity className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
                            <div className="min-w-0 flex-1">
                                <p className="font-semibold text-foreground">Live metrics are stale</p>
                                <p className="mt-0.5 text-muted-foreground">
                                    The latest statistics request failed
                                    {metricsUpdatedAt
                                        ? `; showing the last sample received at ${formatTimeLabel(new Date(metricsUpdatedAt))}.`
                                        : ". Values below may be outdated."}{" "}
                                    Retrying automatically.
                                </p>
                            </div>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => void refresh()}
                            >
                                <RefreshCw className="h-3.5 w-3.5" /> Retry now
                            </Button>
                        </div>
                    )}

                    {/* Dokploy-style Horizontal Tabs synced to ?tab= */}
                    <Tabs value={activeTab} onValueChange={handleTabChange}>
                        <div className="overflow-x-auto pb-1">
                            <TabsList className="server-tabs w-max min-w-full justify-start sm:w-fit">
                                <TabsTrigger value="general">
                                    <ServerIcon className="h-3.5 w-3.5" /> Overview
                                </TabsTrigger>
                                <TabsTrigger value="monitoring">
                                    <Activity className="h-3.5 w-3.5" /> Performance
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
                            <UsageStrip live={live} toggle={setLive} points={telemetry} updated={metricsUpdatedAt} stale={Boolean(metricsError)} />

                            <Card className="power-row p-5">
                                <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                                    <div>
                                        <h2 className="text-sm font-semibold text-foreground">Power controls</h2>
                                        <p className="text-xs text-muted-foreground">
                                            Force stop bypasses a safe shutdown.
                                        </p>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        {!isRunning && <Button
                                            size="sm"
                                            variant="success"
                                            disabled={Boolean(action) || isSuspended || isRunning}
                                            loading={action === "boot"}
                                            onClick={() => handlePower("boot")}
                                        >
                                            <Play className="h-3.5 w-3.5" /> Start
                                        </Button>}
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
                                            variant="outline"
                                            className="text-red-500 hover:bg-red-500/10"
                                            disabled={Boolean(action) || isSuspended || !isRunning}
                                            loading={action === "powerOff"}
                                            onClick={() => handlePower("powerOff")}
                                        >
                                            <PowerOff className="h-3.5 w-3.5" /> Force Stop
                                        </Button>
                                        {caps.vnc && <a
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
                                        </a>}
                                        {caps.resetPassword && <Button
                                            size="sm"
                                            variant="outline"
                                            disabled={isSuspended || resettingPassword}
                                            onClick={resetPassword}
                                        >
                                            <Lock className="h-3.5 w-3.5" /> Reset Password
                                        </Button>}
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

                            <div className="space-y-4">
                                <h2 className="text-sm font-semibold">Server details</h2>
                                <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border lg:grid-cols-4">
                                    {([
                                        [Cpu,'Processor',cores + ' vCPU',cpuModel],
                                        [MemoryStick,'Memory',memTotalGb>0?Number(memTotalGb.toFixed(2))+' GiB':'—',null],
                                        [HardDrive,'Storage',initial.capacity || '—',null],
                                        [Shield,'OS image',osLabel,osKernel],
                                    ] as const).map(([Icon,label,value,detail])=><div key={label} className="min-w-0 bg-surface p-4">
                                        <dt className="flex items-center gap-2 text-xs text-muted-foreground"><Icon size={15}/>{label}</dt>
                                        <dd title={String(value)} className="mt-2 truncate text-sm font-medium">{value}</dd>
                                        {detail && <dd className="truncate text-xs text-muted-foreground">{detail}</dd>}
                                    </div>)}
                                </dl>
                                <div className="grid grid-cols-1 gap-x-8 divide-y divide-border rounded-xl border border-border bg-surface px-5 md:grid-cols-2 md:divide-y-0">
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
                                            <span className="text-muted-foreground">Server ID</span>
                                            <span className="font-mono font-medium text-foreground">{serverId.slice(-8)}</span>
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
                            <TabsContent key={activeTab} value={activeTab} className="mt-4">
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
                onCancel={() => { setPasswordOpen(false); setFallbackPassword(null); }}
                onConfirm={() => { setPasswordOpen(false); setFallbackPassword(null); }}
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
                                {fallbackPassword ? <>Email unavailable. Save this password before closing.
                                    <code className="mt-2 block select-all break-all text-sm text-foreground">{fallbackPassword}</code></>
                                    : "Check your account email for instructions."} A restart may be required.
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


function UsageStrip({points, updated, stale, live, toggle}: {live:boolean; toggle:(on:boolean)=>void; points: TelemetryPoint[]; updated: number | null; stale: boolean}) {
    const [cursor, setCursor] = useState<number | null>(null);
    const metrics = [
        ['CPU', 'cpuPct', '%', '#0ea5e9', Cpu],
        ['Memory', 'memPct', '%', '#14b8a6', MemoryStick],
        ['Inbound', 'netRxMiBps', ' MiB/s', '#9081ee', ArrowDownToLine],
        ['Outbound', 'netTxMiBps', ' MiB/s', '#f28740', ArrowUpFromLine],
    ] as const;
    const first = points[0]?.timestamp ?? 0;
    const end = points.at(-1)?.timestamp ?? first;
    const x = (t:number) => first===end ? 244 : 6+238*(t-first)/(end-first);
    const index = points.findIndex(p=>p.timestamp===cursor);
    const selected = points[index<0 ? points.length-1 : index];
    const inspect = (ratio:number) => {
        if (!points.length) return;
        const target = ratio*250;
        const nearest = points.reduce((a,b)=>Math.abs(x(a.timestamp)-target)<Math.abs(x(b.timestamp)-target)?a:b);
        setCursor(nearest.timestamp);
    };
    return <section aria-label="Resource usage" className="space-y-3">
        <header className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Resource usage</h2>
            <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-2 text-xs tabular-nums text-muted-foreground">
                <span className={'size-1.5 rounded-full '+(!live?'bg-zinc-400':stale?'bg-amber-500':updated?'bg-emerald-500':'bg-zinc-400')}/>
                {!live ? 'Paused' : stale ? 'Refresh delayed' : updated ? 'Updated ' + formatTimeLabel(new Date(updated)) : 'Waiting for update'}
            </span>
            <Switch aria-label="Live updates" checked={live} className="data-[state=checked]:bg-emerald-600" onCheckedChange={value=>{
                setCursor(null);
                toggle(value);
            }}/>
            </div>
        </header>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {metrics.map(([title,key,unit,color,Icon]) => {
                const value = selected?.[key];
                const max = unit === '%' ? 100 : Math.max(0.01, ...points.map(p => p[key] ?? 0))*1.1;
                const y = (n:number) => 72 - 65 * Math.min(n/max, 1);
                const lines:string[] = [], fills:string[]=[];
                let start=0;
                points.forEach((p,i)=>{
                    const n=p[key];
                    if(n==null) return;
                    const px=x(p.timestamp);
                    if(points[i-1]?.[key]==null) { start=px;lines.push('M'+px+','+y(n)); }
                    else lines[lines.length-1]+=' L'+px+','+y(n);
                    if(points[i+1]?.[key]==null) fills.push(lines[lines.length-1]+' L'+px+',77 L'+start+',77 Z');
                });
                const display=value==null?'—':value.toFixed(unit==='%'?1:2)+unit;
                return <div key={key} className="metric-tile relative min-w-0 rounded-xl border border-border bg-surface px-3 pb-3 pt-4 sm:px-4">
                    <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground"><Icon size={16} color={color}/>{title}</div>
                    <div className="mt-2 truncate text-base font-semibold tracking-tight tabular-nums sm:text-xl">{display}</div>
                    <div aria-label={title+' reading'} role="slider" tabIndex={0}
                        aria-valuemin={0} aria-valuemax={Math.max(0,points.length-1)} aria-valuenow={index<0?Math.max(0,points.length-1):index}
                        aria-valuetext={(selected?.time || '')+' '+display}
                        className="relative mt-2 cursor-crosshair touch-pan-y rounded focus-visible:outline-2 focus-visible:outline-orange-500"
                        onPointerMove={e=>{ const r=e.currentTarget.getBoundingClientRect();inspect((e.clientX-r.left)/r.width); }}
                        onPointerDown={e=>{ const r=e.currentTarget.getBoundingClientRect();inspect((e.clientX-r.left)/r.width); }}
                        onPointerLeave={e=>{if(e.pointerType!=='touch')setCursor(null);}}
                        onBlur={()=>setCursor(null)}
                        onKeyDown={e=>{
                            if(e.key==='Escape')setCursor(null);
                            if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)||!points.length)return;
                            e.preventDefault();
                            const pos=index<0?points.length-1:index;
                            const next=e.key==='Home'?0:e.key==='End'?points.length-1:pos+(e.key==='ArrowLeft'?-1:1);
                            setCursor(points[Math.min(points.length-1,Math.max(0,next))].timestamp);
                        }}>
                        <svg aria-hidden="true" className="h-20 w-full" viewBox="0 0 250 80" preserveAspectRatio="none">
                            <defs><linearGradient id={'chart-'+key} x1="0" x2="0" y1="0" y2="1">
                                <stop stopColor={color} stopOpacity=".28"/><stop offset="1" stopColor={color} stopOpacity=".02"/>
                            </linearGradient></defs>
                            <path d="M0 7H250 M0 39H250 M0 72H250" stroke="currentColor" strokeOpacity=".1" strokeDasharray="3 4"/>
                            <path d={fills.join(' ')} fill={'url(#chart-'+key+')'}/>
                            <path d={lines.join(' ')} stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" fill="none"/>
                            {index>=0 && <line x1={x(selected.timestamp)} x2={x(selected.timestamp)} y1="0" y2="78" stroke={color} strokeDasharray="3 2"/>}
                            {value!=null && <circle cx={x(selected.timestamp)} cy={y(value)} r="3.5" fill={color}/>}
                        </svg>
                        {index>=0 && <span className="pointer-events-none absolute right-0 top-0 rounded-md border border-border bg-canvas px-1 py-1 font-mono text-[10px] shadow-sm sm:px-2 sm:text-[11px]">{selected.time} · {display}</span>}
                    </div>
                    <div className="mt-1 flex justify-between text-[11px] tabular-nums text-muted-foreground">
                        {lines.length===0 ? <span>{points.length<2?'Collecting samples…':'No readings available'}</span> : points.length<2 ? <span>First reading</span> : <><span>{points[0].time}</span><span>{points.at(-1)?.time}</span></>}
                    </div>
                </div>;
            })}
        </div>
    </section>;
}
