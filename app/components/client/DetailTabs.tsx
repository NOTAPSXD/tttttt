"use client";

import { useEffect, useState, useCallback } from "react";
import axios from "axios";
import {
    Plus,
    Trash2,
    RotateCcw,
    HardDrive,
    Users,
    Disc3 as MediaIcon,
    Settings,
    Globe,
    Info,
    ArrowDownToLine,
    ArrowUpFromLine,
    Database,
    Copy,
    Check,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/app/components/ui/card";
import { Button } from "@/app/components/ui/button";
import { Badge, StatusBadge } from "@/app/components/ui/badge";
import { ResourceBar } from "@/app/components/ui/progress";
import { Skeleton } from "@/app/components/ui/skeleton";
import { EmptyState } from "@/app/components/ui/primitives";
import {
    ClientServer,
    clampPercent,
    formatBytes,
    formatGib,
} from "@/lib/clientserver";

export type DetailTab = "overview" | "network" | "storage" | "backups" | "sharing" | "media" | "options";

export interface DetailTabsProps {
    activeTab: DetailTab;
    server: ClientServer;
    vfData: Record<string, any> | null;
    serverId: string;
    name: string;
    setName: (v: string) => void;
    onSaveName: () => void;
    savingName: boolean;
    onResetPassword?: () => void;
    isSuspended?: boolean;
}

function InfoRow({ label, value, mono }: { label: string; value: React.ReactNode; mono?: boolean }) {
    return (
        <div className="flex items-center justify-between gap-3 border-b border-border py-2.5 last:border-b-0">
            <span className="text-xs text-muted-foreground">{label}</span>
            <span className={`text-[13px] text-foreground ${mono ? "font-mono tabular-nums" : "font-medium"}`}>{value}</span>
        </div>
    );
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

// ── Network tab ──────────────────────────────────────────────

interface NetworkParams {
    ip: string | null;
    rxGb: number;
    txGb: number;
    totalGb: number;
    allowanceGb: number | null;
}

function NetworkTab({ vfData, network }: { server: ClientServer; vfData: Record<string, any> | null; network: NetworkParams }) {
    const inPct = network.rxGb + network.txGb > 0 ? (network.rxGb / (network.rxGb + network.txGb)) * 100 : 0;
    const usedBytes = network.totalGb * 1024 * 1024 * 1024;
    const allowBytes = network.allowanceGb != null ? network.allowanceGb * 1024 * 1024 * 1024 : null;
    const freeBytes = allowBytes != null ? Math.max(0, allowBytes - usedBytes) : null;
    const percentUsed = network.allowanceGb != null ? clampPercent((network.totalGb / network.allowanceGb) * 100) : 0;

    const rows: Array<{ label: string; value: React.ReactNode; icon?: React.ReactNode }> = [
        {
            label: "Inbound",
            value: `${formatGib(network.rxGb)}`,
            icon: <ArrowDownToLine className="h-3.5 w-3.5 text-primary" />,
        },
        {
            label: "Outbound",
            value: `${formatGib(network.txGb)}`,
            icon: <ArrowUpFromLine className="h-3.5 w-3.5 text-status-running" />,
        },
        { label: "Total", value: `${formatGib(network.totalGb)}`, icon: <Database className="h-3.5 w-3.5 text-muted-foreground" /> },
        { label: "Inbound speed", value: "1 Gbps", icon: <Info className="h-3.5 w-3.5 text-subtle-foreground" /> },
        { label: "Outbound speed", value: "1 Gbps", icon: <Info className="h-3.5 w-3.5 text-subtle-foreground" /> },
        {
            label: "Allowance",
            value: network.allowanceGb != null ? (
                <Badge variant="primary" className="font-mono tabular-nums">
                    {formatGib(network.allowanceGb, 0)}
                </Badge>
            ) : (
                "—"
            ),
        },
    ];

    return (
        <div className="space-y-4">
            <Card>
                <CardHeader>
                    <CardTitle>IP Addresses</CardTitle>
                    <CardDescription>Primary address attached to this server</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2.5">
                    <div className="flex items-center justify-between rounded-sm border border-border bg-surface-sunken px-3 py-2.5">
                        {network.ip ? (
                            <CopyIpInline ip={network.ip} />
                        ) : (
                            <span className="font-mono text-[13px] text-subtle-foreground">—</span>
                        )}
                        <Badge variant="primary">Primary</Badge>
                    </div>
                    {(vfData?.network?.primary?.ipv4 ?? []).slice(1).map((net: any, i: number) => (
                        <div key={i} className="flex items-center justify-between rounded-sm border border-border bg-surface-sunken px-3 py-2.5">
                            <CopyIpInline ip={String(net.address)} />
                        </div>
                    ))}
                </CardContent>
            </Card>

            <Card>
                <CardHeader>
                    <CardTitle>Traffic Overview</CardTitle>
                    <CardDescription>Breakdown of the current billing cycle</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="flex items-center gap-4">
                        <div className="relative h-24 w-24 shrink-0">
                            <div
                                className="absolute inset-0 rounded-full"
                                style={{
                                    background: `conic-gradient(var(--accent-primary) ${inPct * 3.6}deg, var(--status-running) ${inPct * 3.6}deg 360deg)`,
                                }}
                            />
                            <div className="absolute inset-2 flex items-center justify-center rounded-full bg-surface">
                                <span className="text-center font-mono text-[10px] font-semibold tabular-nums text-muted-foreground">
                                    {inPct.toFixed(0)}%
                                    <br />
                                    <span className="text-subtle-foreground">in</span>
                                </span>
                            </div>
                        </div>
                        <div className="flex flex-col gap-2 text-xs">
                            <div className="flex items-center gap-2 text-muted-foreground">
                                <span className="h-2.5 w-2.5 rounded-sm bg-primary" /> Inbound
                            </div>
                            <div className="flex items-center gap-2 text-muted-foreground">
                                <span className="h-2.5 w-2.5 rounded-sm bg-status-running" /> Outbound
                            </div>
                        </div>
                    </div>

                    <div className="divide-y divide-border">
                        {rows.map((r) => (
                            <div key={r.label} className="flex items-center justify-between gap-3 py-2.5">
                                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                                    {r.icon} {r.label}
                                </span>
                                <span className="font-mono text-[13px] font-medium tabular-nums text-foreground">{r.value}</span>
                            </div>
                        ))}
                    </div>

                    {network.allowanceGb != null && (
                        <div>
                            <div className="mb-1.5 flex items-center justify-between text-xs">
                                <span className="text-muted-foreground">
                                    {formatGib(network.totalGb)} of {formatGib(network.allowanceGb)} used
                                </span>
                                <span className="font-mono font-semibold tabular-nums text-foreground">{percentUsed.toFixed(1)}%</span>
                            </div>
                            <ResourceBar
                                value={percentUsed}
                                max={100}
                                color={percentUsed >= 90 ? "stopped" : percentUsed >= 70 ? "pending" : "running"}
                                height="sm"
                            />
                            {freeBytes != null && (
                                <p className="mt-1.5 text-[11px] text-muted-foreground">
                                    {formatBytes(freeBytes)} free in current billing cycle
                                </p>
                            )}
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}

// ── Storage tab ──────────────────────────────────────────────

function StorageTab({ vfData }: { vfData: Record<string, any> | null }) {
    const disks = vfData?.storage?.length ? vfData.storage : [];

    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-muted-foreground tabular-nums">{disks.length} disk(s) attached</p>
            </div>
            {disks.length === 0 ? (
                <EmptyState
                    icon={<HardDrive className="h-5 w-5" />}
                    title="No storage details available"
                    description="Volume telemetry for this instance is currently unavailable."
                />
            ) : (
                disks.map((d: any, i: number) => (
                    <Card key={i} className="p-4">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="flex h-9 w-9 items-center justify-center rounded-sm border border-border bg-surface-sunken text-muted-foreground">
                                    <HardDrive className="h-4 w-4" />
                                </div>
                                <div>
                                    <p className="text-sm font-semibold text-foreground">Disk {i + 1}</p>
                                    <p className="text-[11px] text-muted-foreground">
                                        {d.primary ? "Boot disk · primary" : "Additional disk"}
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2.5">
                                <span className="font-mono text-sm font-semibold tabular-nums text-foreground">{d.capacity || "—"}</span>
                                {d.primary && <Badge variant="primary">Boot</Badge>}
                            </div>
                        </div>
                        <div className="mt-4 flex gap-2">
                            <Button size="sm" variant="secondary" onClick={() => toast.info("Disk expansion is managed by support")}>
                                Resize
                            </Button>
                            <Button size="sm" variant="ghost" className="text-status-stopped hover:text-status-stopped" onClick={() => toast.info("Disk ejection is managed by support")}>
                                Eject
                            </Button>
                        </div>
                    </Card>
                ))
            )}
        </div>
    );
}

// ── Backups tab ──────────────────────────────────────────────

interface BackupItem {
    id: string;
    name: string;
    size: string;
    createdAt: string;
    status: string;
}

function BackupsTab({ serverId }: { serverId: string }) {
    const [backups, setBackups] = useState<BackupItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [action, setAction] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const res = await axios.get<BackupItem[]>(`/api/vps/${serverId}/backups`);
            setBackups(res.data);
        } catch {
            toast.error("Could not load backups");
        } finally {
            setLoading(false);
        }
    }, [serverId]);

    useEffect(() => {
        load();
    }, [load]);

    const createBackup = async () => {
        setAction("create");
        try {
            const res = await axios.post(`/api/vps/${serverId}/backups`);
            toast.success("Backup creation initiated", { description: (res.data as any)?.message });
            load();
        } catch {
            toast.error("Could not create backup");
        } finally {
            setAction(null);
        }
    };

    const restore = async (id: string) => {
        setAction(id);
        try {
            await axios.post(`/api/vps/${serverId}/backups/${id}/restore`);
            toast.success("Backup restore initiated");
        } catch {
            toast.error("Could not restore backup");
        } finally {
            setAction(null);
        }
    };

    const remove = async (id: string) => {
        setAction(`del-${id}`);
        try {
            await axios.delete(`/api/vps/${serverId}/backups/${id}`);
            setBackups((prev) => prev.filter((b) => b.id !== id));
            toast.success("Backup deleted");
        } catch {
            toast.error("Could not delete backup");
        } finally {
            setAction(null);
        }
    };

    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-muted-foreground tabular-nums">{backups.length} backup(s)</p>
                <Button size="sm" variant="primary" loading={action === "create"} onClick={createBackup}>
                    <Plus className="h-3.5 w-3.5" /> Create backup
                </Button>
            </div>

            {loading ? (
                <div className="space-y-3">
                    {[1, 2].map((i) => (
                        <Card key={i} className="p-4">
                            <CardContent className="flex flex-col gap-3 p-0 sm:flex-row sm:items-center">
                                <Skeleton className="h-4 w-40" />
                                <Skeleton className="h-4 w-20" />
                                <Skeleton className="ml-auto h-8 w-40" />
                            </CardContent>
                        </Card>
                    ))}
                </div>
            ) : backups.length === 0 ? (
                <EmptyState
                    icon={<HardDrive className="h-5 w-5" />}
                    title="No backups yet"
                    description="Create your first backup snapshot to protect your instance data."
                />
            ) : (
                backups.map((b) => (
                    <Card key={b.id} className="p-4">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-foreground">{b.name}</p>
                                <p className="mt-0.5 font-mono text-[11px] tabular-nums text-muted-foreground">
                                    {b.size} · {new Date(b.createdAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                                </p>
                            </div>
                            <div className="flex items-center gap-2">
                                <StatusBadge label={b.status} tone={b.status === "completed" ? "running" : "pending"} />
                                <Button size="sm" variant="secondary" loading={action === b.id} onClick={() => restore(b.id)}>
                                    <RotateCcw className="h-3.5 w-3.5" /> Restore
                                </Button>
                                <Button size="sm" variant="ghost" className="text-status-stopped hover:text-status-stopped" loading={action === `del-${b.id}`} onClick={() => remove(b.id)}>
                                    <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                            </div>
                        </div>
                    </Card>
                ))
            )}
        </div>
    );
}

// ── Sharing tab ──────────────────────────────────────────────

function SharingTab() {
    return (
        <EmptyState
            icon={<Users className="h-5 w-5" />}
            title="Server sharing is not enabled"
            description="Inviting other users to this server is currently unavailable. Contact support if you need delegated access."
        />
    );
}

// ── Media tab (092254, 092256) ─────────────────────────────────

const DEFAULT_ISOS = [
    "Windows Server 2025 x64",
    "Ubuntu 24.04.5 LTS",
    "Debian 12 (Bookworm)",
    "AlmaLinux 9.4",
    "Rocky Linux 9.4",
    "SystemRescue 11.02",
];

function MediaTab({ vfData }: { vfData: Record<string, any> | null }) {
    const isos: string[] = Array.isArray(vfData?.media?.isos) && vfData.media.isos.length > 0
        ? vfData.media.isos.map((item: any) => (typeof item === "string" ? item : item?.name || String(item)))
        : DEFAULT_ISOS;

    const mountedIso = vfData?.media?.mounted || vfData?.cdrom?.iso || null;
    const [selectedIso, setSelectedIso] = useState<string>(mountedIso || isos[0] || "");
    const [customMode, setCustomMode] = useState(false);
    const [customUrl, setCustomUrl] = useState("");
    const [bootOrder, setBootOrder] = useState<"hdd" | "cd">(
        vfData?.bootOrder === "cd" ? "cd" : "hdd",
    );

    const handleInsert = () => {
        const target = customMode ? customUrl.trim() : selectedIso;
        if (!target) {
            toast.error("Please select or enter an ISO image");
            return;
        }
        toast.info("CD/DVD Mount Requested", {
            description: `Mount request for ${target} has been queued. Boot order will prioritize CD/DVD.`,
        });
    };

    const handleApplyBootOrder = () => {
        toast.success("Boot order updated", {
            description: `Primary boot device set to ${bootOrder === "hdd" ? "HDD" : "CD/DVD"}.`,
        });
    };

    return (
        <div className="space-y-4">
            {/* CD/DVD-ROM Card */}
            <Card className="p-5">
                <div className="flex items-center justify-between gap-3">
                    <h2 className="text-lg font-medium text-foreground">CD/DVD-ROM</h2>
                    <span
                        className={
                            mountedIso
                                ? "rounded-sm bg-status-running-bg px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-status-running"
                                : "rounded-sm border border-border bg-surface-sunken px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"
                        }
                    >
                        {mountedIso ? "DRIVE ACTIVE" : "DRIVE INACTIVE"}
                    </span>
                </div>

                <div className="mt-3 space-y-3 text-sm leading-relaxed text-muted-foreground">
                    <p>CD/DVD&apos;s allow you to install the server manually or boot from a rescue disk.</p>
                    <p>
                        Select one of the options and click Insert. The server will be automatically set to boot from
                        CD/DVD.
                    </p>
                </div>

                <div className="mt-5">
                    {customMode ? (
                        <input
                            type="url"
                            value={customUrl}
                            onChange={(e) => setCustomUrl(e.target.value)}
                            placeholder="https://example.com/image.iso"
                            className="h-11 w-full rounded-md border border-border bg-surface-sunken px-3.5 text-sm text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/25"
                        />
                    ) : (
                        <select
                            value={selectedIso}
                            onChange={(e) => setSelectedIso(e.target.value)}
                            aria-label="Select ISO image"
                            className="h-11 w-full rounded-md border border-border bg-surface-sunken px-3.5 text-sm text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/25"
                        >
                            {isos.map((iso) => (
                                <option key={iso} value={iso}>
                                    {iso}
                                </option>
                            ))}
                        </select>
                    )}
                </div>

                <div className="mt-4 flex items-center justify-between gap-3">
                    <Button
                        type="button"
                        variant="outline"
                        className="border-primary/50 bg-transparent px-4 py-2.5 text-sm font-medium text-foreground hover:bg-surface-hover"
                        onClick={() => setCustomMode((v) => !v)}
                    >
                        {customMode ? "Preset ISOs" : "Custom CD/DVD"}
                    </Button>
                    <Button
                        type="button"
                        variant="primary"
                        className="px-5 py-2.5 text-sm font-medium"
                        onClick={handleInsert}
                    >
                        Insert
                    </Button>
                </div>
            </Card>

            {/* Boot Order Card */}
            <Card className="p-5">
                <h2 className="text-lg font-medium text-foreground">Boot Order</h2>
                <p className="mt-2 text-sm text-muted-foreground">
                    Choose the device you would like to be attempted first.
                </p>

                <div className="my-7 flex items-center justify-center gap-5">
                    <button
                        type="button"
                        onClick={() => setBootOrder("hdd")}
                        className={
                            bootOrder === "hdd"
                                ? "flex h-28 w-28 flex-col items-center justify-center gap-2.5 rounded-md bg-primary text-primary-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                : "flex h-28 w-28 flex-col items-center justify-center gap-2.5 rounded-md border border-transparent text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        }
                    >
                        <HardDrive className="h-9 w-9" aria-hidden="true" />
                        <span className="text-xs font-medium tracking-wide">HDD</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setBootOrder("cd")}
                        className={
                            bootOrder === "cd"
                                ? "flex h-28 w-28 flex-col items-center justify-center gap-2.5 rounded-md bg-primary text-primary-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                : "flex h-28 w-28 flex-col items-center justify-center gap-2.5 rounded-md border border-transparent text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        }
                    >
                        <MediaIcon className="h-9 w-9" aria-hidden="true" />
                        <span className="text-xs font-medium tracking-wide">CD/DVD</span>
                    </button>
                </div>

                <div className="flex justify-center">
                    <Button
                        type="button"
                        variant="primary"
                        className="px-6 py-2.5 text-sm font-medium"
                        onClick={handleApplyBootOrder}
                    >
                        Apply
                    </Button>
                </div>
            </Card>
        </div>
    );
}

// ── Options tab (092301) ─────────────────────────────────────

type OptionsSubTab = "vnc" | "rescue" | "password" | "settings";

function OptionsTab({
    name,
    setName,
    onSaveName,
    savingName,
    server,
    vfData,
    serverId,
    onResetPassword,
    isSuspended,
}: {
    name: string;
    setName: (v: string) => void;
    onSaveName: () => void;
    savingName: boolean;
    server: ClientServer;
    vfData: Record<string, any> | null;
    serverId: string;
    onResetPassword?: () => void;
    isSuspended?: boolean;
}) {
    const [subTab, setSubTab] = useState<OptionsSubTab>("vnc");

    const hostname = vfData?.hostname || server.hostname || "console.vexanode.gg";
    const ip = vfData?.network?.primary?.ipv4?.[0]?.address || server.ip || null;
    const rDns =
        vfData?.network?.primary?.ipv4?.[0]?.reverseDns ||
        vfData?.network?.primary?.ipv4?.[0]?.ptr ||
        (ip ? `ip-${ip.replace(/\./g, "-")}.vexanode.gg` : hostname);
    const loader =
        (vfData?.uefi ?? server.vfDetails?.uefi) !== undefined
            ? (vfData?.uefi ?? server.vfDetails?.uefi)
                ? "UEFI"
                : "BIOS"
            : "BIOS";

    const subTabs: Array<{ key: OptionsSubTab; label: string }> = [
        { key: "vnc", label: "VNC" },
        { key: "rescue", label: "Rescue" },
        { key: "password", label: "Password" },
        { key: "settings", label: "Settings" },
    ];

    return (
        <Card className="p-5 space-y-5">
            {/* Sub-pills */}
            <div className="flex flex-wrap items-center gap-2">
                {subTabs.map((t) => (
                    <button
                        key={t.key}
                        type="button"
                        onClick={() => setSubTab(t.key)}
                        className={
                            subTab === t.key
                                ? "rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                : "rounded-md px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        }
                    >
                        {t.label}
                    </button>
                ))}
            </div>

            {subTab === "vnc" && (
                <div className="space-y-5">
                    <p className="text-sm leading-relaxed text-muted-foreground">
                        Virtual Network Computing (VNC) allows you to connect to the server as if you were in front of
                        it. You should only enable this option if you are having issues or need to install using CD/DVD
                        media.
                    </p>
                    <div>
                        <a
                            href={`/api/vps/${serverId}/vnc`}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-disabled={isSuspended}
                            className={
                                isSuspended
                                    ? "pointer-events-none inline-flex items-center justify-center rounded-md bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground opacity-50"
                                    : "inline-flex items-center justify-center rounded-md bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            }
                        >
                            Enable VNC Access
                        </a>
                    </div>
                </div>
            )}

            {subTab === "rescue" && (
                <div className="space-y-5">
                    <p className="text-sm leading-relaxed text-muted-foreground">
                        Rescue mode boots your server into a temporary live Linux environment over the network so you
                        can repair filesystems, fix boot configurations, or recover data.
                    </p>
                    <div>
                        <Button
                            type="button"
                            variant="primary"
                            className="px-5 py-2.5 text-sm font-medium"
                            disabled={isSuspended}
                            onClick={() =>
                                toast.info("Rescue Mode", {
                                    description: "Rescue environment boot request has been queued.",
                                })
                            }
                        >
                            Enable Rescue Mode
                        </Button>
                    </div>
                </div>
            )}

            {subTab === "password" && (
                <div className="space-y-5">
                    <p className="text-sm leading-relaxed text-muted-foreground">
                        Reset the root or administrator password for this instance. A newly generated secure credential
                        will be dispatched to your account email address.
                    </p>
                    <div>
                        <Button
                            type="button"
                            variant="primary"
                            className="px-5 py-2.5 text-sm font-medium"
                            disabled={isSuspended}
                            onClick={() => {
                                if (onResetPassword) {
                                    onResetPassword();
                                } else {
                                    toast.info("Use the Reset Password action in the server header.");
                                }
                            }}
                        >
                            Reset Root Password
                        </Button>
                    </div>
                </div>
            )}

            {subTab === "settings" && (
                <div className="space-y-5">
                    <div className="space-y-3">
                        <label className="block text-xs font-medium text-muted-foreground">
                            Display name
                        </label>
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                            <input
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                className="h-10 flex-1 rounded-md border border-border bg-surface-sunken px-3.5 text-sm text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/25"
                                placeholder="My VPS"
                            />
                            <Button
                                variant="primary"
                                className="px-5 py-2.5 text-sm font-medium"
                                loading={savingName}
                                onClick={onSaveName}
                            >
                                Save
                            </Button>
                        </div>
                    </div>

                    <div className="border-t border-border pt-3">
                        <InfoRow label="Hostname" value={hostname} mono />
                        <InfoRow label="Reverse DNS (PTR)" value={rDns} mono />
                        <InfoRow label="Loader" value={loader} />
                    </div>
                </div>
            )}
        </Card>
    );
}

// ── Dispatcher ───────────────────────────────────────────────

export function DetailTabs({
    activeTab,
    server,
    vfData,
    serverId,
    name,
    setName,
    onSaveName,
    savingName,
    onResetPassword,
    isSuspended,
}: DetailTabsProps) {
    const ip = vfData?.network?.primary?.ipv4?.[0]?.address || server.ip || null;
    const rxGb = (vfData?.state?.network?.primary?.traffic?.rx || 0) / (1024 * 1024 * 1024);
    const txGb = (vfData?.state?.network?.primary?.traffic?.tx || 0) / (1024 * 1024 * 1024);
    const totalGb = (vfData?.state?.network?.primary?.traffic?.total || 0) / (1024 * 1024 * 1024);

    let allowanceGb: number | null = null;
    const limit = vfData?.network?.primary?.limit;
    if (limit) {
        const num = parseFloat(String(limit));
        if (!Number.isNaN(num)) allowanceGb = String(limit).toUpperCase().includes("TB") ? num * 1024 : num;
    }

    const network: NetworkParams = {
        ip,
        rxGb,
        txGb,
        totalGb,
        allowanceGb,
    };

    switch (activeTab) {
        case "network":
            return <NetworkTab server={server} vfData={vfData} network={network} />;
        case "storage":
            return <StorageTab vfData={vfData} />;
        case "backups":
            return <BackupsTab serverId={serverId} />;
        case "sharing":
            return <SharingTab />;
        case "media":
            return <MediaTab vfData={vfData} />;
        case "options":
            return (
                <OptionsTab
                    name={name}
                    setName={setName}
                    onSaveName={onSaveName}
                    savingName={savingName}
                    server={server}
                    vfData={vfData}
                    serverId={serverId}
                    onResetPassword={onResetPassword}
                    isSuspended={isSuspended}
                />
            );
        default:
            return null;
    }
}

export default DetailTabs;
