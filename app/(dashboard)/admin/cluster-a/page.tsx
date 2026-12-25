import { connectDB, User, Server } from "@/lib/db";
import { getAdapter } from "@/lib/providers";
import { getSyncCounts } from "@/lib/sync";
import { isAdmin, normalizeRole } from "@/lib/permissions";
import { Server as ServerIcon, Cpu, Database, ArrowLeft, Zap } from "lucide-react";
import Link from "next/link";
import ServerAssigner from "@/app/components/ServerAssigner";

import { Badge, StatusBadge } from "@/app/components/ui/badge";
import { ChassisAlert } from "@/app/components/ui/chassis-alert";

export default async function Vm1Page() {
    await connectDB();

    // 1. Users for assigner modal
    const [usersData, serverCounts] = await Promise.all([
        User.find().select("name email role status suspended").lean(),
        Server.aggregate([{ $group: { _id: "$ownerId", count: { $sum: 1 } } }]),
    ]);
    const countMap = new Map(serverCounts.map((s: any) => [s._id ? String(s._id) : null, s.count]));

    const users = usersData.map((u: any) => ({
        id: String(u._id),
        _id: String(u._id),
        name: u.name || "User",
        email: u.email || "",
        role: normalizeRole(u.role),
        status: u.suspended ? "suspended" : u.status || "active",
        _count: { servers: countMap.get(String(u._id)) || 0 },
    }));

    // 2. DB assignments for VM1 cluster
    let dbServers: any[] = [];
    try {
        const rawDbServers = await Server.find({
            $or: [
                { providerType: { $in:["provider_a","virtfusion"] } },
                { providerType: { $exists: false } },
                { providerType: null },
            ],
        }).populate("ownerId","name email role status suspended").lean();

        dbServers = rawDbServers.map((s: any) => ({
            ...s,
            id: String(s._id),
            _id: String(s._id),
            user: s.ownerId
                ? { ...s.ownerId, id: String(s.ownerId._id), _id: String(s.ownerId._id) }
                : null,
            userId: s.ownerId ? String(s.ownerId._id) : null,
        }));
    } catch (e) {
        console.error("DB Error", e);
    }

    // 3. Upstream catalog (VM1)
    let vfServers: any[] = [];
    let upstreamError: string | null = null;
    try {
        const adapter = getAdapter("provider_a");
        vfServers = (await adapter.listUpstream()) || [];
    } catch (e: any) {
        upstreamError = e?.message || "VirtFusion API unavailable.";
        console.warn("[vm1] VM1 catalog unavailable:", upstreamError);
    }

    // Fallback to DB records if upstream API failed/returned empty
    if (vfServers.length === 0 && dbServers.length > 0) {
        vfServers = dbServers.map((s: any) => ({
            id: s.providerServerId || s.id,
            name: s.name || s.hostname || s.ip || "Server",
            hostname: s.hostname || null,
            ip: s.ip || null,
            cpu: s.cpu || null,
            ram: s.ram || null,
            disk: s.disk || null,
            status: s.suspended ? "SUSPENDED" : (s.status || "UNKNOWN"),
            state: { running: String(s.status || "").toUpperCase() === "RUNNING" },
        }));
    }

    // 4. Merge provider catalog with DB assignments
    const hidden = new Set(dbServers.filter(s=>s.providerDeletedAt || s.missingSince).map(s=>String(s.providerServerId)));
    vfServers = vfServers.filter(s=>!hidden.has(String(s.id)));
    const dbServerMap = new Map(
        dbServers.filter((s: any) => !s.providerDeletedAt).map((s: any) => [s.providerServerId, s])
    );

    const combinedServers = vfServers.map((vf: any) => {
        const db = dbServerMap.get(String(vf.id));
        return {
            ...vf,
            assignedTo: db?.user || null,
            localId: db?.id || null,
            renewalDate: db?.renewalDate || null,
        };
    });

    const totalServersCount = vfServers.length;
    const assignedServersCount = combinedServers.filter((s: any) => s.assignedTo).length;
    const unassignedServersCount = Math.max(0, totalServersCount - assignedServersCount);
    const runningServersCount = combinedServers.filter(
        (s: any) => s.state?.running === true || s.status === "RUNNING"
    ).length;

    const totalCpu = vfServers.reduce(
        (acc, s) => acc + (parseInt(String(s.cpu || "").match(/\d+/)?.[0] || "0") || 0),
        0
    );
    const totalRam = vfServers.reduce(
        (acc, s) => acc + (parseInt(String(s.memory || "").match(/\d+/)?.[0] || "0") || 0),
        0
    );

    const serializedUsers = users;
    const serializedCombinedServers = JSON.parse(JSON.stringify(combinedServers));

    const cardBaseClass = "bg-surface border border-border p-4 rounded-md transition-colors hover:border-border-strong";

    return (
        <div className="space-y-6 pb-16 w-full">
            {/* Upstream health — surfaced so a token/credential fault is never silent */}
            {upstreamError && (
                <ChassisAlert
                    tone="warn"
                    title="Cluster A upstream API unreachable"
                    detail={
                        <>
                            <code>{upstreamError}</code> — live inventory could not be read.
                            The table below falls back to the last recorded database state.
                        </>
                    }
                />
            )}

            {/* Breadcrumb & Header */}
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div>
                    <div className="flex items-center gap-2 mb-2">
                        <Link
                            href="/admin"
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
                        >
                            <ArrowLeft className="w-3.5 h-3.5" /> Back to Overview
                        </Link>
                        <span className="text-subtle-foreground">•</span>
                        <Badge variant="primary" className="font-mono">CLUSTER VM1</Badge>
                    </div>
                    <h2 className="text-2xl font-semibold text-foreground tracking-tight flex items-center gap-2.5">
                        <ServerIcon className="w-6 h-6 text-primary" />
                        Cluster A — Primary
                    </h2>
                    <p className="text-muted-foreground mt-1 text-sm">
                        Primary hypervisor cluster, automated instance provisioning, and client resource allocation.
                    </p>
                </div>

                <div className="flex items-center gap-2.5 w-full md:w-auto">
                    <Link
                        href="/admin/cluster-b"
                        className="bg-surface hover:bg-surface-hover border border-border-strong text-foreground px-3.5 py-2 rounded-sm text-xs font-medium transition-colors flex items-center justify-center gap-2"
                    >
                        Switch to Cluster B &rarr;
                    </Link>
                </div>
            </div>

            {/* Top Stat Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className={cardBaseClass}>
                    <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-medium text-muted-foreground">Total Instances</span>
                        <ServerIcon className="w-4 h-4 text-subtle-foreground" />
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-2xl font-semibold text-foreground tabular-nums">{totalServersCount}</h3>
                        <Badge variant="primary">Cluster A</Badge>
                    </div>
                    <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground border-t border-border pt-2.5 tabular-nums">
                        <span className="text-primary font-medium">{assignedServersCount} Assigned</span>
                        <span className="text-subtle-foreground">•</span>
                        <span>{unassignedServersCount} Available</span>
                    </div>
                </div>

                <div className={cardBaseClass}>
                    <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-medium text-muted-foreground">Running Status</span>
                        <Zap className="w-4 h-4 text-subtle-foreground" />
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-2xl font-semibold text-foreground tabular-nums">{runningServersCount}</h3>
                        <StatusBadge
                            label="Active"
                            tone={runningServersCount > 0 ? "running" : "stopped"}
                            pulse={runningServersCount > 0}
                        />
                    </div>
                    <div className="mt-3 flex items-center gap-2 text-xs text-status-running border-t border-border pt-2.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-status-running" />
                        <span>Online &amp; Operational</span>
                    </div>
                </div>

                <div className={cardBaseClass}>
                    <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-medium text-muted-foreground">Allocated Compute</span>
                        <Cpu className="w-4 h-4 text-subtle-foreground" />
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-2xl font-semibold text-foreground tabular-nums">
                            {totalCpu} <span className="text-xs font-normal text-subtle-foreground">vCPUs</span>
                        </h3>
                        <Badge variant="default">vCPU</Badge>
                    </div>
                    <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground border-t border-border pt-2.5">
                        <span>Cluster A Hypervisors</span>
                    </div>
                </div>

                <div className={cardBaseClass}>
                    <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-medium text-muted-foreground">Allocated RAM</span>
                        <Database className="w-4 h-4 text-subtle-foreground" />
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-2xl font-semibold text-foreground tabular-nums">
                            {(totalRam / 1024).toFixed(1)} <span className="text-xs font-normal text-subtle-foreground">GB</span>
                        </h3>
                        <Badge variant="default">Memory</Badge>
                    </div>
                    <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground border-t border-border pt-2.5">
                        <span>High-Speed DDR4/DDR5 ECC</span>
                    </div>
                </div>
            </div>

            {/* Inventory & Assigner Table */}
            <div className="space-y-4">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div>
                        <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
                            <ServerIcon className="w-4 h-4 text-primary" />
                            Cluster A Server Inventory
                        </h3>
                        <p className="text-xs text-muted-foreground mt-0.5">
                            Assign and manage Cluster A servers for platform users.
                        </p>
                    </div>
                    <div className="flex gap-2 text-xs font-mono tabular-nums">
                        <Badge variant="primary" className="py-1 px-2.5">
                            {assignedServersCount} ASSIGNED
                        </Badge>
                        <Badge variant="default" className="py-1 px-2.5">
                            {unassignedServersCount} AVAILABLE
                        </Badge>
                    </div>
                </div>

                <ServerAssigner
                    servers={serializedCombinedServers}
                    users={serializedUsers}
                    providerType="provider_a"
                />
            </div>

            <Link className="text-sm hover:underline" href="/admin/removed-servers">Review removed servers →</Link>
        </div>
    );
}
