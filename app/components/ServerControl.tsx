"use client";

import { useState, useEffect } from "react";
import axios from "axios";
import {
    Play, Square, RotateCcw, Terminal, Power, RefreshCw, Key, ChevronLeft, Server, X,
    Check, Copy, Shield, Wifi, HardDrive, AlertCircle, Globe, Download, Upload, Cpu,
    MemoryStick, Save, History, ArrowRight, MapPin, ShieldCheck, ShieldAlert, Info, Lock
} from "lucide-react";
import { AreaChart, Area, ResponsiveContainer, XAxis, YAxis, Tooltip as RechartsTooltip, CartesianGrid } from "recharts";
import { useRouter } from "next/navigation";
import { useNotifications } from "@/app/contexts/NotificationContext";
import { useServerStream } from "@/app/hooks/useServerStream";
import {
    ServerLocation,
    extractProviderLocation,
    flagForCountry,
    locationLabel,
    parseCpuCores,
    parseMemoryMb,
} from "@/lib/clientserver";
import { cn } from "@/app/components/ui/cn";
import { Button } from "@/app/components/ui/button";
import { Badge, StatusBadge } from "@/app/components/ui/badge";
import { ConfirmDialog } from "@/app/components/ui/dialog";
import { ResourceBar } from "@/app/components/ui/progress";
import { StatusDot } from "@/app/components/ui/primitives";

type PowerAction = "boot" | "restart" | "shutdown" | "powerOff";

const POWER_LABELS: Record<PowerAction, string> = {
    boot: "Starting",
    restart: "Restarting",
    shutdown: "Stopping",
    powerOff: "Force Stopping",
};

function parsePercentOrNull(value: unknown): number | null {
    if (value == null || value === "" || typeof value === "boolean") return null;
    const parsed = parseFloat(String(value).replace("%", "").trim());
    return Number.isFinite(parsed) ? Math.max(0, Math.min(100, parsed)) : null;
}

function liveCpuPercent(primary: any, fallback: any): number | null {
    const state = primary?.state || {};
    if (state.cpuAvailable === false) return null;
    return parsePercentOrNull(state.cpu ?? state.cpuPct ?? primary?.cpuUsage)
        ?? parsePercentOrNull(fallback?.state?.cpu ?? fallback?.state?.cpuPct ?? fallback?.cpuUsage);
}

function parseMemoryUsedMb(value: unknown): number | null {
    if (value == null || value === "" || typeof value === "boolean") return null;
    const str = String(value).toUpperCase();
    const num = parseFloat(str);
    if (!Number.isFinite(num) || num < 0) return null;
    if (str.includes("GB")) return Math.round(num * 1024);
    if (str.includes("TB")) return Math.round(num * 1024 * 1024);
    return Math.round(num);
}

function memoryPercent(primary: any, fallback: any): number | null {
    const state = primary?.state || {};
    const fallbackState = fallback?.state || {};
    if (state.memAvailable === false) return null;

    const raw = state.memory ?? state.memUsedMb ?? fallbackState.memory ?? fallbackState.memUsedMb;
    if (raw != null && raw !== "") {
        const str = String(raw).toUpperCase();
        if (str.includes("%")) return parsePercentOrNull(str);
        const usedMb = parseMemoryUsedMb(str);
        if (usedMb == null) return null;
        const totalMb = parseMemoryMb(primary?.memory ?? fallback?.memory);
        return totalMb > 0 ? Math.max(0, Math.min(100, (usedMb / totalMb) * 100)) : null;
    }

    return parsePercentOrNull(state.memPct ?? fallbackState.memPct);
}

function parseBandwidthGb(value: unknown): number | null {
    if (value == null || value === "") return null;
    const num = Number(value);
    if (Number.isFinite(num)) return num > 0 ? num : null;
    const str = String(value).toUpperCase();
    const parsed = parseFloat(str);
    if (!Number.isFinite(parsed) || parsed <= 0) return null;
    if (str.includes("PB")) return parsed * 1024 * 1024;
    if (str.includes("TB")) return parsed * 1024;
    if (str.includes("MB")) return parsed / 1024;
    return parsed;
}

function formatMemory(mb: number): string {
    if (!Number.isFinite(mb) || mb <= 0) return "Not reported";
    if (mb >= 1024) return `${(mb / 1024).toFixed(mb % 1024 === 0 ? 0 : 1)} GB`;
    return `${Math.round(mb)} MB`;
}

function broadcastAddress(ip: unknown, netmask: unknown): string | null {
    const parseIpv4 = (value: unknown): number[] | null => {
        if (typeof value !== "string") return null;
        const parts = value.trim().split(".").map(Number);
        return parts.length === 4 && parts.every((part) => Number.isInteger(part) && part >= 0 && part <= 255)
            ? parts
            : null;
    };
    const ipParts = parseIpv4(ip);
    if (!ipParts) return null;

    let maskParts: number[] | null = parseIpv4(netmask);
    if (!maskParts && Number.isFinite(Number(netmask))) {
        const bits = Number(netmask);
        if (!Number.isInteger(bits) || bits < 0 || bits > 32) return null;
        const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
        maskParts = [(mask >>> 24) & 255, (mask >>> 16) & 255, (mask >>> 8) & 255, mask & 255];
    }
    if (!maskParts) return null;

    return ipParts.map((part, index) => part | (~maskParts[index] & 255)).join(".");
}

function locationSourceLabel(source?: string | null): string {
    switch (source) {
        case "provider":
            return "Provider";
        case "database":
            return "Panel database";
        case "geoip":
        case "geoip:ipwhois":
        case "geoip:ipinfo":
        case "geoip:ipapi":
            return "IP geolocation";
        default:
            return "Not reported";
    }
}

export default function ServerControl({ initialVfData, serverId, initialLocation = null }: { initialVfData: any; serverId: string; initialLocation?: ServerLocation | null }) {
    const { data: vfData, status: streamStatus } = useServerStream(serverId, initialVfData);
    const [loadingAction, setLoadingAction] = useState("");
    const [activeTab, setActiveTab] = useState("overview");
    const [cpuHistory, setCpuHistory] = useState<Array<{ time: string; value: number | null }>>([]);
    const [memHistory, setMemHistory] = useState<Array<{ time: string; value: number | null }>>([]);
    const [resetModalOpen, setResetModalOpen] = useState(false);
    const [newPassword, setNewPassword] = useState("");
    const [newHostname, setNewHostname] = useState(initialVfData.hostname || "");
    const [newServerName, setNewServerName] = useState(initialVfData.name || "");
    const [copiedIp, setCopiedIp] = useState(false);
    const [confirmPowerAction, setConfirmPowerAction] = useState<PowerAction | null>(null);
    const router = useRouter();
    const { showNotification } = useNotifications();

    // --- History Tracking ---
    useEffect(() => {
        if (!vfData) return;

        const timestamp = new Date().toLocaleTimeString("en-US", {
            hour12: false,
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
        });
        const cpuVal = liveCpuPercent(vfData, initialVfData);
        const memVal = memoryPercent(vfData, initialVfData);

        // Providers that don't expose live utilisation (e.g. Virtualizor)
        // must not accumulate a flat fake-zero history.
        if (cpuVal == null && memVal == null) return;

        setCpuHistory((prev) => [...prev.slice(-19), { time: timestamp, value: cpuVal }]);
        setMemHistory((prev) => [...prev.slice(-19), { time: timestamp, value: memVal }]);
    }, [vfData]);

    // --- Handlers ---
    const handlePower = async (action: PowerAction) => {
        setLoadingAction(action);
        try {
            await axios.post(`/api/vps/${serverId}/power`, { action });
            showNotification({
                type: "success",
                title: "Infrastructure Command",
                message: `${action.toUpperCase()} command successfully executed on node.`,
                serverId,
                serverName: vfData.name,
            });
        } catch (e: any) {
            const errorMsg = e.response?.data?.error || "Power Command Refused";
            showNotification({
                type: "error",
                title: "Command Failure",
                message: errorMsg,
                serverId,
                serverName: vfData.name,
            });
        } finally {
            setLoadingAction("");
            setConfirmPowerAction(null);
        }
    };

    const handleResetPass = async () => {
        setLoadingAction("reset");
        try {
            const res = await axios.post(`/api/vps/${serverId}/reset-password`);
            setNewPassword(res.data.expectedPassword);
            showNotification({
                type: "success",
                title: "Security Event",
                message: "Root credentials successfully regenerated.",
            });
        } catch {
            showNotification({
                type: "error",
                title: "Reset Blocked",
                message: "Credential regeneration failed security checks.",
            });
        } finally {
            setLoadingAction("");
        }
    };

    const handleUpdateSettings = async () => {
        setLoadingAction("settings");
        try {
            await axios.patch(`/api/vps/${serverId}/settings`, {
                name: newServerName.trim(),
                hostname: newHostname.trim(),
            });
            showNotification({
                type: "success",
                title: "Profile Updated",
                message: "Server configuration updated successfully.",
            });
        } catch {
            showNotification({
                type: "error",
                title: "Update Failed",
                message: "Could not synchronize configuration changes.",
            });
        } finally {
            setLoadingAction("");
        }
    };

    const handleCopyIp = async () => {
        if (!ip || ip === "Not assigned") return;
        try {
            await navigator.clipboard.writeText(ip);
            setCopiedIp(true);
            setTimeout(() => setCopiedIp(false), 1800);
        } catch {
            // Clipboard API unavailable
        }
    };

    // --- Calculations ---
    const traffic = vfData.state?.trafficAvailable === false
        ? null
        : vfData.state?.network?.primary?.traffic || vfData.traffic || null;
    const toGibOrNull = (value: unknown): number | null => {
        if (value == null || value === "") return null;
        const num = Number(value);
        return Number.isFinite(num) ? num / (1024 * 1024 * 1024) : null;
    };
    const inbound = toGibOrNull(traffic?.rx);
    const outbound = toGibOrNull(traffic?.tx);
    const totalNet = toGibOrNull(traffic?.total) ?? (inbound != null && outbound != null ? inbound + outbound : null);

    // Prefer live values, fall back to the initial payload. Never invent a
    // limit: when the provider reports none, the UI shows "Not reported".
    const limitValue = vfData.network?.primary?.limit ?? initialVfData.network?.primary?.limit;
    const allowance = parseBandwidthGb(limitValue);
    const netPercent = allowance && allowance > 0 && totalNet != null
        ? Math.min((totalNet / allowance) * 100, 100)
        : null;

    const currentCpu = liveCpuPercent(vfData, initialVfData);
    const currentMem = memoryPercent(vfData, initialVfData);

    const primaryNet =
        vfData.network?.primary?.ipv4?.[0] ?? initialVfData.network?.primary?.ipv4?.[0] ?? null;
    const ipv4List: any[] = vfData.network?.primary?.ipv4 || initialVfData.network?.primary?.ipv4 || [];
    const ip = primaryNet?.address || vfData.ip || initialVfData.ip || "Not assigned";

    const providerLocation = extractProviderLocation(vfData) ?? extractProviderLocation(initialVfData);
    const location = providerLocation ?? initialLocation;
    const locationText = location ? locationLabel(location.city, location.country) : "";
    const locationFlag = location ? flagForCountry(location.countryCode || location.country) : "";
    const computeNode =
        vfData.node?.name || vfData.hypervisor?.name || initialVfData.node?.name || null;

    const cpuCores =
        Number(vfData.state?.cpu_count) ||
        Number(initialVfData.state?.cpu_count) ||
        Number(initialVfData.cores) ||
        parseCpuCores(vfData.cpu ?? initialVfData.cpu);
    const memoryTotalMb = parseMemoryMb(vfData.memory ?? initialVfData.memory);
    const diskCapacity = initialVfData.storage?.[0]?.capacity || initialVfData.disk || null;
    const osName =
        vfData.os?.name || vfData.os || initialVfData.os?.name || initialVfData.os || initialVfData.template?.name || null;
    const dnsServers: string[] = (
        vfData.network?.primary?.nameservers || vfData.nameservers || vfData.dns ||
        initialVfData.network?.primary?.nameservers || initialVfData.nameservers || []
    ).map((entry: any) => String(typeof entry === "string" ? entry : entry?.address || entry?.ip || "")).filter(Boolean);
    const snapshotRecords: any[] = vfData.snapshots || vfData.backups || initialVfData.snapshots || initialVfData.backups || [];
    const isRunning = !!vfData.state?.running;
    const isPowerBusy = loadingAction === "boot" || loadingAction === "restart" || loadingAction === "shutdown" || loadingAction === "powerOff";

    const tabs = [
        { id: "overview", label: "Overview" },
        { id: "network", label: "Network / IPs" },
        { id: "storage", label: "Storage / Backups" },
        { id: "security", label: "Security" },
        { id: "settings", label: "Settings" },
    ];

    return (
        <div className="min-h-screen bg-canvas text-foreground font-sans">
            <div className="max-w-[1400px] mx-auto px-4 lg:px-6 py-6 space-y-6">
                {/* 1. Top Summary Header Card */}
                <header className="bg-surface border border-border rounded-md p-5 space-y-4">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        {/* Left: Identity & Meta */}
                        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                            <Button
                                type="button"
                                variant="secondary"
                                size="icon"
                                onClick={() => router.back()}
                                aria-label="Go back"
                                className="shrink-0"
                            >
                                <ChevronLeft className="w-4 h-4" />
                            </Button>

                            <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2.5">
                                    <h1 className="text-lg font-semibold text-foreground tracking-tight truncate">
                                        {vfData.name || vfData.hostname || "VPS Instance"}
                                    </h1>
                                    <span className="text-[11px] font-mono text-muted-foreground bg-surface-sunken border border-border px-2 py-0.5 rounded-sm">
                                        {serverId}
                                    </span>
                                    <StatusBadge
                                        label={isRunning ? "Running" : "Stopped"}
                                        tone={isRunning ? "running" : "stopped"}
                                        pulse={isRunning}
                                    />
                                    {isPowerBusy && (
                                        <StatusBadge
                                            label={`Queued -> ${POWER_LABELS[loadingAction as PowerAction] || loadingAction}...`}
                                            tone="pending"
                                            pulse
                                        />
                                    )}
                                </div>

                                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                    <button
                                        type="button"
                                        onClick={handleCopyIp}
                                        className="inline-flex items-center gap-1.5 font-mono text-foreground bg-surface-sunken hover:bg-surface-hover border border-border px-2 py-0.5 rounded-sm transition-colors"
                                        title="Copy IPv4 address"
                                    >
                                        <span>{ip}</span>
                                        {copiedIp ? (
                                            <Check className="w-3 h-3 text-status-running" />
                                        ) : (
                                            <Copy className="w-3 h-3 text-subtle-foreground" />
                                        )}
                                    </button>
                                    {vfData.hostname && (
                                        <>
                                            <span className="text-border-strong">&bull;</span>
                                            <span className="font-mono text-xs text-muted-foreground">
                                                {vfData.hostname}
                                            </span>
                                        </>
                                    )}
                                    <span className="text-border-strong">&bull;</span>
                                    <span
                                        className="inline-flex items-center gap-1.5 text-[11px]"
                                        title={
                                            location
                                                ? `Location source: ${location.source}`
                                                : "The provider did not report a location for this server"
                                        }
                                    >
                                        <MapPin className="w-3 h-3 text-subtle-foreground" />
                                        {location ? (
                                            <span>
                                                {locationFlag} {locationText}
                                            </span>
                                        ) : (
                                            <span className="text-subtle-foreground">Location not reported</span>
                                        )}
                                    </span>
                                    <span className="text-border-strong">&bull;</span>
                                    <span className="inline-flex items-center gap-1.5 text-[11px]">
                                        <StatusDot
                                            tone={streamStatus === "connected" ? "running" : "pending"}
                                            pulse={streamStatus !== "connected"}
                                        />
                                        {streamStatus === "connected" ? "Live Telemetry" : "Connecting..."}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Right: Power & Console Action Toolbar */}
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <Button
                                type="button"
                                variant="success"
                                size="sm"
                                disabled={isRunning || isPowerBusy}
                                loading={loadingAction === "boot"}
                                onClick={() => handlePower("boot")}
                            >
                                {loadingAction === "boot" ? (
                                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                    <Play className="w-3.5 h-3.5" />
                                )}
                                Start
                            </Button>

                            <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                disabled={!isRunning || isPowerBusy}
                                loading={loadingAction === "restart"}
                                onClick={() => handlePower("restart")}
                            >
                                <RotateCcw className={cn("w-3.5 h-3.5", loadingAction === "restart" && "animate-spin")} />
                                Restart
                            </Button>

                            <Button
                                type="button"
                                variant="danger"
                                size="sm"
                                disabled={!isRunning || isPowerBusy}
                                loading={loadingAction === "shutdown"}
                                onClick={() => setConfirmPowerAction("shutdown")}
                            >
                                <Square className="w-3.5 h-3.5" />
                                Stop
                            </Button>

                            <Button
                                type="button"
                                variant="danger"
                                size="sm"
                                disabled={!isRunning || isPowerBusy}
                                loading={loadingAction === "powerOff"}
                                onClick={() => setConfirmPowerAction("powerOff")}
                            >
                                <Power className="w-3.5 h-3.5" />
                                Force Stop
                            </Button>

                            <div className="h-5 w-px bg-border mx-0.5 hidden sm:block" />

                            <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                onClick={() => window.open(`/api/vps/${serverId}/vnc`, "_blank")}
                            >
                                <Terminal className="w-3.5 h-3.5" />
                                VNC Console
                            </Button>

                            <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => window.location.reload()}
                                title="Refresh telemetry"
                                aria-label="Refresh telemetry"
                            >
                                <RefreshCw className={cn("w-4 h-4", loadingAction ? "animate-spin" : "")} />
                            </Button>
                        </div>
                    </div>

                    {/* 2. Sub-Navigation Tabs */}
                    <nav className="flex items-center gap-1 border-t border-border pt-3 -mb-5 overflow-x-auto">
                        {tabs.map((tab) => {
                            const isActive = activeTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setActiveTab(tab.id)}
                                    className={cn(
                                        "px-3.5 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 transition-colors",
                                        isActive
                                            ? "border-primary text-foreground"
                                            : "border-transparent text-muted-foreground hover:text-foreground",
                                    )}
                                >
                                    {tab.label}
                                </button>
                            );
                        })}
                    </nav>
                </header>

                {/* 3. Tab Content */}
                <main>
                    {activeTab === "overview" && (
                        <div className="space-y-6">
                            {/* Top Metric Cards */}
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                <MetricCard
                                    label="CPU Usage"
                                    value={currentCpu == null ? "—" : currentCpu.toFixed(1)}
                                    unit={currentCpu == null ? "" : "%"}
                                    icon={<Cpu className="w-4 h-4 text-primary" />}
                                    trend={cpuHistory}
                                    color="var(--accent-primary)"
                                />
                                <MetricCard
                                    label="Memory Usage"
                                    value={currentMem == null ? "—" : currentMem.toFixed(1)}
                                    unit={currentMem == null ? "" : "%"}
                                    icon={<MemoryStick className="w-4 h-4 text-status-pending" />}
                                    trend={memHistory}
                                    color="var(--status-pending)"
                                />
                                <SimpleMetricCard
                                    label="Inbound Traffic"
                                    value={inbound == null ? "—" : inbound.toFixed(2)}
                                    unit={inbound == null ? "" : "GB"}
                                    icon={<Download className="w-4 h-4 text-status-running" />}
                                />
                                <SimpleMetricCard
                                    label="Outbound Traffic"
                                    value={outbound == null ? "—" : outbound.toFixed(2)}
                                    unit={outbound == null ? "" : "GB"}
                                    icon={<Upload className="w-4 h-4 text-primary" />}
                                />
                            </div>

                            {/* Split Grid: Left (2/3) Telemetry Charts, Right (1/3) Spec Well */}
                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                                {/* Left: Live Telemetry Charts & Bandwidth */}
                                <div className="lg:col-span-2 space-y-6">
                                    {/* CPU Telemetry Chart */}
                                    <div className="bg-surface border border-border rounded-md overflow-hidden">
                                        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
                                            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                                CPU &amp; Memory Telemetry
                                            </h2>
                                            <div className="flex items-center gap-4 text-[11px] font-medium text-muted-foreground">
                                                <span className="inline-flex items-center gap-1.5">
                                                    <span className="w-2 h-2 rounded-full bg-primary" />
                                                    CPU ({currentCpu == null ? "Not reported" : `${currentCpu.toFixed(1)}%`})
                                                </span>
                                                <span className="inline-flex items-center gap-1.5">
                                                    <span className="w-2 h-2 rounded-full bg-status-pending" />
                                                    RAM ({currentMem == null ? "Not reported" : `${currentMem.toFixed(1)}%`})
                                                </span>
                                            </div>
                                        </div>
                                        <div className="p-5">
                                        {cpuHistory.some((point) => point.value != null) ? (
                                            <div className="h-[260px] w-full">
                                                <ResponsiveContainer width="100%" height="100%">
                                                    <AreaChart data={cpuHistory}>
                                                        <defs>
                                                            <linearGradient id="vfCpuGrad" x1="0" y1="0" x2="0" y2="1">
                                                                <stop offset="5%" stopColor="var(--accent-primary)" stopOpacity={0.18} />
                                                                <stop offset="95%" stopColor="var(--accent-primary)" stopOpacity={0} />
                                                            </linearGradient>
                                                        </defs>
                                                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-default)" vertical={false} />
                                                        <XAxis
                                                            dataKey="time"
                                                            stroke="var(--text-muted)"
                                                            fontSize={10}
                                                            tickLine={false}
                                                            axisLine={false}
                                                        />
                                                        <YAxis
                                                            domain={[0, 100]}
                                                            stroke="var(--text-muted)"
                                                            fontSize={10}
                                                            tickFormatter={(val) => `${val}%`}
                                                            tickLine={false}
                                                            axisLine={false}
                                                            width={36}
                                                        />
                                                        <RechartsTooltip
                                                            contentStyle={{
                                                                backgroundColor: "var(--bg-elevated)",
                                                                border: "1px solid var(--border-strong)",
                                                                borderRadius: "6px",
                                                                fontSize: "12px",
                                                                color: "var(--text-primary)",
                                                            }}
                                                            itemStyle={{ color: "var(--text-primary)", fontWeight: 600 }}
                                                            labelStyle={{ color: "var(--text-muted)", marginBottom: "2px" }}
                                                        />
                                                        <Area
                                                            type="monotone"
                                                            dataKey="value"
                                                            name="CPU"
                                                            stroke="var(--accent-primary)"
                                                            fillOpacity={1}
                                                            fill="url(#vfCpuGrad)"
                                                            strokeWidth={1.5}
                                                        />
                                                    </AreaChart>
                                                </ResponsiveContainer>
                                            </div>
                                        ) : (
                                            <div className="flex h-[260px] w-full flex-col items-center justify-center gap-2 text-center">
                                                <Cpu className="h-5 w-5 text-subtle-foreground" aria-hidden="true" />
                                                <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
                                                    Live CPU/memory utilisation is not reported by this provider.
                                                </p>
                                            </div>
                                        )}
                                        </div>
                                    </div>

                                    {/* Network Transfer Card */}
                                    <div className="bg-surface border border-border rounded-md p-5 space-y-4">
                                        <div className="flex items-end justify-between gap-4">
                                            <div>
                                                <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                                                    Monthly Bandwidth Transfer
                                                </p>
                                                <div className="flex items-baseline gap-2 mt-1">
                                                    <span className="text-2xl font-semibold font-mono tabular-nums text-foreground">
                                                        {totalNet == null ? "—" : `${totalNet.toFixed(2)} GB`}
                                                    </span>
                                                    <span className="text-xs font-mono text-muted-foreground">
                                                        {allowance ? `/ ${allowance} GB` : "/ no limit reported"}
                                                    </span>
                                                </div>
                                            </div>
                                            <span className="text-xs font-mono tabular-nums font-medium text-muted-foreground">
                                                {netPercent != null ? `${netPercent.toFixed(1)}% Used` : allowance ? "Usage not reported" : "Unlimited / unknown"}
                                            </span>
                                        </div>

                                        {netPercent != null ? <ResourceBar value={netPercent} /> : null}

                                        <div className="grid grid-cols-2 gap-4 pt-3 border-t border-border">
                                            <div className="flex items-center gap-3">
                                                <div className="p-2 bg-status-running-bg rounded-sm text-status-running">
                                                    <Download className="w-4 h-4" />
                                                </div>
                                                <div>
                                                    <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                                                        Received
                                                    </p>
                                                    <p className="text-sm font-mono tabular-nums font-semibold text-foreground">
                                                        {inbound == null ? "—" : `${inbound.toFixed(2)} GB`}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-3">
                                                <div className="p-2 bg-primary-soft rounded-sm text-primary">
                                                    <Upload className="w-4 h-4" />
                                                </div>
                                                <div>
                                                    <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
                                                        Transmitted
                                                    </p>
                                                    <p className="text-sm font-mono tabular-nums font-semibold text-foreground">
                                                        {outbound == null ? "—" : `${outbound.toFixed(2)} GB`}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Right: Inset Spec Well & Quick Actions */}
                                <div className="lg:col-span-1 space-y-6">
                                    <div className="bg-surface border border-border rounded-md overflow-hidden">
                                        <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                                            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                                Instance Specifications
                                            </h2>
                                            <Server className="w-4 h-4 text-subtle-foreground" />
                                        </div>
                                        <div className="p-4 space-y-3">
                                            <div className="bg-surface-sunken border border-border rounded-sm p-3 font-mono text-xs space-y-2.5">
                                                <SpecRow label="vCPU" value={cpuCores > 0 ? `${cpuCores} Cores` : "Not reported"} />
                                                <SpecRow
                                                    label="Memory"
                                                    value={memoryTotalMb > 0 ? formatMemory(memoryTotalMb) : "Not reported"}
                                                />
                                                <SpecRow label="Storage" value={diskCapacity || "Not reported"} />
                                                <SpecRow
                                                    label="Bandwidth"
                                                    value={allowance ? `${allowance} GB / mo` : "Not reported"}
                                                />
                                                <SpecRow label="Operating System" value={osName || "Not reported"} />
                                                <div className="border-t border-border my-2" />
                                                <SpecRow label="IPv4" value={ip} />
                                                <SpecRow label="Gateway" value={primaryNet?.gateway || "Not reported"} />
                                                <SpecRow label="Netmask" value={primaryNet?.netmask || "Not reported"} />
                                                <SpecRow
                                                    label="Location"
                                                    value={
                                                        location
                                                            ? `${locationFlag} ${locationText}`
                                                            : "Not reported"
                                                    }
                                                />
                                                <SpecRow label="Compute Node" value={computeNode || "Not reported"} />
                                                <SpecRow label="Hostname" value={vfData.hostname || "Not reported"} />
                                            </div>

                                            <Button
                                                type="button"
                                                variant="secondary"
                                                size="md"
                                                className="w-full justify-between"
                                                onClick={() => window.open(`/api/vps/${serverId}/vnc`, "_blank")}
                                            >
                                                <span className="inline-flex items-center gap-2">
                                                    <Terminal className="w-4 h-4 text-primary" />
                                                    Launch VNC Console
                                                </span>
                                                <ArrowRight className="w-3.5 h-3.5 text-muted-foreground" />
                                            </Button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === "network" && (
                        <div className="space-y-6">
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                                <StatTile icon={<Wifi className="w-4 h-4 text-primary" />} label="Primary IPv4" value={ip} />
                                <StatTile
                                    icon={<Globe className="w-4 h-4 text-primary" />}
                                    label="Bandwidth Limit"
                                    value={allowance ? `${allowance} GB / mo` : "Not reported"}
                                />
                                <StatTile
                                    icon={<Server className="w-4 h-4 text-primary" />}
                                    label="IPv4 Addresses"
                                    value={ipv4List.length}
                                />
                                <StatTile
                                    icon={<MapPin className="w-4 h-4 text-primary" />}
                                    label="Location"
                                    value={location ? `${locationFlag} ${locationText}` : "Not reported"}
                                />
                            </div>

                            <div className="bg-surface border border-border rounded-md overflow-hidden">
                                <div className="px-5 py-3.5 border-b border-border">
                                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                        IPv4 Configuration
                                    </h3>
                                </div>
                                <div className="p-5 space-y-4">
                                    {ipv4List.length === 0 ? (
                                        <p className="text-xs text-muted-foreground">
                                            No IPv4 configuration was reported by the provider.
                                        </p>
                                    ) : (
                                        ipv4List.map((net: any, i: number) => (
                                            <div
                                                key={net.address || i}
                                                className="flex flex-col lg:flex-row lg:items-center gap-6 p-5 bg-surface-sunken border border-border rounded-sm"
                                            >
                                                <div className="flex-1 space-y-1">
                                                    <p className="text-[11px] font-medium uppercase tracking-wider text-subtle-foreground">
                                                        Primary Infrastructure Address
                                                    </p>
                                                    <h4 className="text-2xl font-semibold font-mono text-foreground tracking-tight">
                                                        {net.address || "Not assigned"}
                                                    </h4>
                                                </div>

                                                <div className="h-px w-full lg:h-24 lg:w-px bg-border" />

                                                <div className="grid grid-cols-2 gap-6 font-mono text-xs min-w-[240px]">
                                                    <div>
                                                        <p className="text-[11px] text-subtle-foreground uppercase">Gateway</p>
                                                        <p className="text-foreground font-medium mt-0.5">
                                                            {net.gateway || "Not reported"}
                                                        </p>
                                                    </div>
                                                    <div>
                                                        <p className="text-[11px] text-subtle-foreground uppercase">Subnet Mask</p>
                                                        <p className="text-foreground font-medium mt-0.5">
                                                            {net.netmask || "Not reported"}
                                                        </p>
                                                    </div>
                                                    <div>
                                                        <p className="text-[11px] text-subtle-foreground uppercase">Broadcast</p>
                                                        <p className="text-foreground font-medium mt-0.5">
                                                            {broadcastAddress(net.address, net.netmask) || "Not reported"}
                                                        </p>
                                                    </div>
                                                    <div>
                                                        <p className="text-[11px] text-subtle-foreground uppercase">Location</p>
                                                        <p className="text-foreground font-medium mt-0.5">
                                                            {locationText || "Not reported"}
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>

                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                <div className="bg-surface border border-border rounded-md p-5 space-y-3">
                                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                        Datacenter
                                    </h4>
                                    <div className="space-y-2 text-xs">
                                        <div className="flex items-center justify-between">
                                            <span className="text-muted-foreground">Location</span>
                                            <span className="font-medium text-foreground">
                                                {location ? `${locationFlag} ${locationText}` : "Not reported"}
                                            </span>
                                        </div>
                                        <div className="flex items-center justify-between">
                                            <span className="text-muted-foreground">Source</span>
                                            <span className="font-medium text-foreground">
                                                {locationSourceLabel(location?.source)}
                                            </span>
                                        </div>
                                        <div className="flex items-center justify-between">
                                            <span className="text-muted-foreground">Compute node</span>
                                            <span className="font-mono font-medium text-foreground">
                                                {computeNode || "Not reported"}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                <div className="bg-surface border border-border rounded-md p-5 space-y-3">
                                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                        Nameservers
                                    </h4>
                                    {dnsServers.length > 0 ? (
                                        <div className="space-y-2">
                                            {dnsServers.map((server, idx) => (
                                                <div
                                                    key={`${server}-${idx}`}
                                                    className="flex items-center justify-between px-3.5 py-2.5 bg-surface-sunken border border-border rounded-sm"
                                                >
                                                    <span className="text-xs font-medium text-muted-foreground">
                                                        {idx === 0 ? "DNS Primary" : `DNS ${idx + 1}`}
                                                    </span>
                                                    <span className="text-xs font-mono font-semibold text-foreground">{server}</span>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="text-xs text-muted-foreground leading-relaxed">
                                            Not reported by the provider for this instance.
                                        </p>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === "storage" && (
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                            <div className="lg:col-span-2 bg-surface border border-border rounded-md overflow-hidden">
                                <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
                                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                        Storage
                                    </h3>
                                </div>
                                <div className="p-5 space-y-4">
                                    {(vfData.storage || []).map((disk: any, i: number) => (
                                        <div
                                            key={i}
                                            className="bg-surface-sunken border border-border rounded-sm p-5 space-y-4"
                                        >
                                            <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                                                <div className="w-11 h-11 bg-surface border border-border rounded-sm flex items-center justify-center text-primary shrink-0">
                                                    <HardDrive className="w-5 h-5" />
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <div className="flex items-center gap-2.5">
                                                        <h4 className="text-sm font-semibold text-foreground">
                                                            {disk.primary ? "Primary disk" : `Disk ${i + 1}`}
                                                        </h4>
                                                        {disk.primary && <Badge variant="primary">BOOT NODE</Badge>}
                                                    </div>
                                                    <div className="flex flex-wrap gap-6 mt-2 text-xs">
                                                        <div>
                                                            <span className="text-subtle-foreground">Capacity: </span>
                                                            <span className="font-mono font-semibold text-foreground">{disk.capacity || "Not reported"}</span>
                                                        </div>
                                                        <div>
                                                            <span className="text-subtle-foreground">Read: </span>
                                                            <span className="font-mono text-muted-foreground">{disk.readSpeed || disk.read || "Not reported"}</span>
                                                        </div>
                                                        <div>
                                                            <span className="text-subtle-foreground">IOPS: </span>
                                                            <span className="font-mono text-status-running">{disk.iops || "Not reported"}</span>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="pt-4 border-t border-border grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                                                <div className="space-y-1.5">
                                                    <div className="flex justify-between text-xs">
                                                        <span className="text-muted-foreground">Storage Endurance (TBW)</span>
                                                        <span className="font-mono tabular-nums text-foreground">
                                                            {Number.isFinite(Number(disk.endurancePct)) && disk.endurancePct != null
                                                                ? `${Number(disk.endurancePct).toFixed(1)}%`
                                                                : disk.endurance || "Not reported"}
                                                        </span>
                                                    </div>
                                                    {Number.isFinite(Number(disk.endurancePct)) && disk.endurancePct != null ? (
                                                        <ResourceBar value={Number(disk.endurancePct)} color="running" />
                                                    ) : null}
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="space-y-6">
                                <div className="bg-surface border border-border rounded-md p-5 space-y-4">
                                    <div className="flex items-center gap-2.5">
                                        <History className="w-4 h-4 text-primary" />
                                        <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                            Snapshot Automation
                                        </h4>
                                    </div>
                                    <div className="space-y-2">
                                        {snapshotRecords.length > 0 ? (
                                            snapshotRecords.map((snap: any, idx: number) => (
                                                <div
                                                    key={snap.id || snap.reference || idx}
                                                    className="p-3 bg-surface-sunken border border-border rounded-sm flex justify-between items-center"
                                                >
                                                    <div>
                                                        <p className="text-xs font-medium text-foreground">
                                                            {snap.name || snap.label || `Snapshot ${idx + 1}`}
                                                        </p>
                                                        <p className="text-[11px] text-subtle-foreground mt-0.5">
                                                            {snap.createdAt || snap.date || snap.created || "Not reported"}
                                                        </p>
                                                    </div>
                                                    <StatusBadge
                                                        label={String(snap.status || snap.state || "UNKNOWN").toUpperCase()}
                                                        tone={String(snap.status || snap.state || "").toLowerCase().includes("ready") || String(snap.status || "").toLowerCase().includes("complete") ? "running" : "muted"}
                                                    />
                                                </div>
                                            ))
                                        ) : (
                                            <p className="text-xs text-muted-foreground">
                                                No snapshot or backup records were reported for this server.
                                            </p>
                                        )}
                                    </div>
                                </div>

                                <div className="bg-surface border border-border rounded-md p-5 space-y-3">
                                    <div className="flex items-center gap-2.5">
                                        <Server className="w-4 h-4 text-primary" />
                                        <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                            Operating System
                                        </h4>
                                    </div>
                                    <div className="flex items-center justify-between text-xs">
                                        <span className="text-muted-foreground">Installed image</span>
                                        <span className="font-medium text-foreground">{osName || "Not reported"}</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === "security" && (
                        <div className="space-y-6">
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                                <StatTile icon={<ShieldCheck className="w-4 h-4 text-status-running" />} label="Firewall Status" value={vfData.firewall?.status || vfData.security?.firewall || "Not reported"} />
                                <StatTile icon={<Lock className="w-4 h-4 text-primary" />} label="Encryption" value={vfData.encryption || vfData.security?.encryption || "Not reported"} />
                                <StatTile icon={<ShieldAlert className="w-4 h-4 text-primary" />} label="DDoS Filtering" value={vfData.ddos?.status || vfData.security?.ddos || "Not reported"} />
                                <StatTile icon={<Info className="w-4 h-4 text-muted-foreground" />} label="Last Login" value={vfData.lastLogin || vfData.security?.lastLogin || "Not reported"} />
                            </div>

                            <div className="bg-surface border border-border rounded-md overflow-hidden">
                                <div className="px-5 py-3.5 border-b border-border">
                                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                        Security Access &amp; Credentials
                                    </h3>
                                </div>
                                <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5">
                                    <div className="bg-surface-sunken border border-border p-5 rounded-sm space-y-4">
                                        <div className="w-10 h-10 bg-status-pending-bg border border-status-pending/25 rounded-sm flex items-center justify-center text-status-pending">
                                            <Key className="w-5 h-5" />
                                        </div>
                                        <div>
                                            <h4 className="text-sm font-semibold text-foreground">Root Credential Reset</h4>
                                            <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
                                                Generating a new root password will immediately synchronize it with the server instance. This action is irreversible.
                                            </p>
                                        </div>
                                        <Button
                                            type="button"
                                            variant="primary"
                                            size="md"
                                            onClick={() => setResetModalOpen(true)}
                                        >
                                            Generate New Credentials
                                        </Button>
                                    </div>

                                    <div className="bg-surface-sunken border border-border p-5 rounded-sm space-y-4">
                                        <div className="w-10 h-10 bg-primary-soft border border-primary/20 rounded-sm flex items-center justify-center text-primary">
                                            <Shield className="w-5 h-5" />
                                        </div>
                                        <div>
                                            <h4 className="text-sm font-semibold text-foreground">Traffic Mitigation</h4>
                                            <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
                                                Provider-reported mitigation status is shown below when available.
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-2.5 px-3 py-2 bg-surface border border-border rounded-sm">
                                            <StatusDot tone={vfData.ddos?.status || vfData.security?.ddos ? "running" : "muted"} />
                                            <span className="text-xs font-medium text-foreground">
                                                Mitigation Engine: {vfData.ddos?.status || vfData.security?.ddos || "Not reported"}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === "settings" && (
                        <div className="bg-surface border border-border rounded-md overflow-hidden">
                            <div className="px-5 py-3.5 border-b border-border">
                                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                    Server Configuration
                                </h3>
                            </div>
                            <div className="p-6 space-y-6 max-w-2xl">
                                <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-muted-foreground">Identity Label</label>
                                    <div className="relative">
                                        <Server className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-subtle-foreground" />
                                        <input
                                            type="text"
                                            value={newServerName}
                                            onChange={(e) => setNewServerName(e.target.value)}
                                            className="w-full h-9 bg-surface-sunken border border-border rounded-sm pl-9 pr-3 text-sm text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                                            placeholder="Instance Name"
                                        />
                                    </div>
                                    <p className="text-xs text-subtle-foreground">
                                        Display name used across your control panel dashboard.
                                    </p>
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-xs font-medium text-muted-foreground">Infrastructure Hostname</label>
                                    <div className="relative">
                                        <Globe className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-subtle-foreground" />
                                        <input
                                            type="text"
                                            value={newHostname}
                                            onChange={(e) => setNewHostname(e.target.value)}
                                            className="w-full h-9 bg-surface-sunken border border-border rounded-sm pl-9 pr-3 text-sm font-mono text-foreground focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                                            placeholder="node.example.com"
                                        />
                                    </div>
                                    <p className="text-xs text-subtle-foreground">
                                        Internal OS hostname for identity recognition (requires reboot to apply fully).
                                    </p>
                                </div>

                                <div className="pt-2 flex items-center gap-3">
                                    <Button
                                        type="button"
                                        variant="primary"
                                        size="md"
                                        onClick={handleUpdateSettings}
                                        disabled={loadingAction === "settings"}
                                        loading={loadingAction === "settings"}
                                    >
                                        <Save className="w-4 h-4" />
                                        {loadingAction === "settings" ? "Synchronizing..." : "Save Modifications"}
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="secondary"
                                        size="md"
                                        onClick={() => {
                                            setNewServerName(initialVfData.name || "");
                                            setNewHostname(initialVfData.hostname || "");
                                        }}
                                    >
                                        Discard Changes
                                    </Button>
                                </div>
                            </div>
                        </div>
                    )}
                </main>

                {/* Power Confirmation Modal */}
                <ConfirmDialog
                    open={confirmPowerAction !== null}
                    title={confirmPowerAction === "powerOff" ? "Force Stop Instance?" : "Stop Instance?"}
                    description={
                        confirmPowerAction === "powerOff"
                            ? "Force stopping immediately cuts virtual power and may cause unsaved data loss or filesystem corruption."
                            : "Gracefully shuts down the operating system. Active connections will be terminated."
                    }
                    confirmLabel={confirmPowerAction === "powerOff" ? "Force Stop" : "Stop Instance"}
                    danger
                    loading={loadingAction === "shutdown" || loadingAction === "powerOff"}
                    onConfirm={() => {
                        if (confirmPowerAction) handlePower(confirmPowerAction);
                    }}
                    onCancel={() => setConfirmPowerAction(null)}
                />

                {/* Root Password Reset Modal */}
                {resetModalOpen && (
                    <div
                        className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
                        role="dialog"
                        aria-modal="true"
                    >
                        <div className="bg-surface-elevated border border-border-strong rounded-lg shadow-lg w-full max-w-md overflow-hidden">
                            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
                                <h3 className="text-sm font-semibold text-foreground">Root Credential Reset</h3>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setResetModalOpen(false);
                                        setNewPassword("");
                                    }}
                                    className="p-1 rounded-sm text-muted-foreground hover:text-foreground hover:bg-surface-hover transition-colors"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            <div className="p-5">
                                {!newPassword ? (
                                    <div className="space-y-4">
                                        <div className="bg-status-pending-bg border border-status-pending/25 p-3.5 rounded-sm flex gap-3">
                                            <AlertCircle className="w-4 h-4 text-status-pending shrink-0 mt-0.5" />
                                            <p className="text-xs text-foreground leading-relaxed">
                                                Authorization requested for root credential regeneration. This will initiate an internal system sync and may briefly interrupt active SSH sessions.
                                            </p>
                                        </div>
                                        <div className="flex justify-end gap-2">
                                            <Button
                                                type="button"
                                                variant="secondary"
                                                size="md"
                                                onClick={() => setResetModalOpen(false)}
                                            >
                                                Cancel
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="primary"
                                                size="md"
                                                onClick={handleResetPass}
                                                disabled={!!loadingAction}
                                                loading={loadingAction === "reset"}
                                            >
                                                {loadingAction === "reset" ? "Syncing..." : "Execute Regeneration"}
                                            </Button>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        <div className="bg-surface-sunken border border-border p-4 rounded-sm text-center">
                                            <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider mb-2">
                                                New Root Password
                                            </p>
                                            <p className="text-2xl font-semibold font-mono text-foreground select-all">
                                                {newPassword}
                                            </p>
                                        </div>
                                        <p className="text-xs text-muted-foreground text-center">
                                            This credential is shown once. Save it securely before closing this dialog.
                                        </p>
                                        <Button
                                            type="button"
                                            variant="primary"
                                            size="md"
                                            className="w-full"
                                            onClick={() => {
                                                setResetModalOpen(false);
                                                setNewPassword("");
                                            }}
                                        >
                                            Done
                                        </Button>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

// --- Sub-components ---

function SpecRow({ label, value }: { label: string; value: string | number }) {
    return (
        <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground">{label}</span>
            <span className="text-foreground font-medium truncate">{value}</span>
        </div>
    );
}

function StatTile({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | number }) {
    return (
        <div className="bg-surface border border-border rounded-md p-4 flex items-center gap-3.5">
            <div className="w-9 h-9 rounded-sm bg-surface-sunken border border-border flex items-center justify-center shrink-0">
                {icon}
            </div>
            <div>
                <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">{label}</p>
                <p className="text-sm font-semibold text-foreground mt-0.5">{value}</p>
            </div>
        </div>
    );
}

function MetricCard({
    label,
    value,
    unit,
    icon,
    trend,
    color,
}: {
    label: string;
    value: string | number;
    unit: string;
    icon: React.ReactNode;
    trend: Array<{ time?: string; value: number | null }>;
    color: string;
}) {
    return (
        <div className="bg-surface border border-border rounded-md p-4 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">{label}</span>
                {icon}
            </div>
            <div className="flex items-baseline gap-1">
                <span className="text-2xl font-semibold tabular-nums text-foreground">{value}</span>
                <span className="text-xs text-muted-foreground font-mono">{unit}</span>
            </div>
            <div className="h-9 w-full">
                {trend.some((point) => point.value != null) ? (
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={trend}>
                            <Area
                                type="monotone"
                                dataKey="value"
                                stroke={color}
                                strokeWidth={1.5}
                                fill={color}
                                fillOpacity={0.12}
                                isAnimationActive={false}
                            />
                        </AreaChart>
                    </ResponsiveContainer>
                ) : (
                    <p className="text-[11px] font-medium text-muted-foreground">Not reported by provider</p>
                )}
            </div>
        </div>
    );
}

function SimpleMetricCard({
    label,
    value,
    unit,
    icon,
}: {
    label: string;
    value: string | number;
    unit: string;
    icon: React.ReactNode;
}) {
    return (
        <div className="bg-surface border border-border rounded-md p-4 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">{label}</span>
                {icon}
            </div>
            <div className="flex items-baseline gap-1">
                <span className="text-2xl font-semibold tabular-nums text-foreground">{value}</span>
                <span className="text-xs text-muted-foreground font-mono">{unit}</span>
            </div>
            <div className="h-9 flex items-end">
                <span className="text-[11px] font-mono text-subtle-foreground">Cumulative counter</span>
            </div>
        </div>
    );
}
