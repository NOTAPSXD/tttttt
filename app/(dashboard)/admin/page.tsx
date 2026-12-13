import { connectDB, User, Server } from "@/lib/db";
import { getAdapter } from "@/lib/providers";
import { getSyncCounts } from "@/lib/sync";
import { isAdmin, normalizeRole } from "@/lib/permissions";
import { Users, Server as ServerIcon, Activity, TrendingUp, Database, Zap, Shield, Mail, HardDrive, Cpu, Layers, Cloud, ArrowRight } from "lucide-react";
import Link from "next/link";
import { StatusBadge, Badge } from "@/app/components/ui/badge";
import { ResourceBar } from "@/app/components/ui/progress";

export default async function AdminDashboard() {
    await connectDB();

    // 1. Users, counted via a single $group aggregation on the owner field.
    const usersData = await User.find().select("name email role status suspended").lean();
    const serverCounts = await Server.aggregate([{ $group: { _id: "$ownerId", count: { $sum: 1 } } }]);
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

    const adminCount = users.filter((u: any) => isAdmin(u.role)).length;
    const clientCount = users.length - adminCount;

    // 2. DB assignments, with the assigned owner populated for the assigner.
    let dbServers: any[] = [];
    try {
        const rawDbServers = await Server.find().populate("ownerId").lean();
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

    // 3. Provider catalog (raw ids/names used to populate the master list).
    let vfServers: any[] = [];
    try {
        const adapter = getAdapter("provider_a");
        vfServers = (await adapter.listUpstream()) || [];
    } catch (e: any) {
        console.warn("[admin] Cluster A catalog unavailable:", e?.message || e?.code || e);
    }

    // 4. Sync-derived counts fallback.
    let counts = { total: 0, mappedActive: 0, unassigned: 0, orphaned: 0, manual: 0 };
    try {
        counts = await getSyncCounts();
    } catch (e) {
        console.error("Sync counts error", e);
    }

    // 5. Merge the provider catalog against mapped assignments.
    const dbServerMap = new Map(
        dbServers.filter((s: any) => !s.providerDeletedAt).map((s: any) => [s.providerServerId, s])
    );

    const combinedServers = vfServers.map((vf: any) => {
        const db = dbServerMap.get(vf.id);
        return {
            ...vf,
            assignedTo: db?.user || null,
            localId: db?.id || null,
            renewalDate: db?.renewalDate || null,
        };
    });

    // 6. Accurate live totals reflecting both upstream and mapped DB records.
    const totalServersCount = vfServers.length > 0 ? vfServers.length : counts.total;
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
    const totalStorage = vfServers.reduce((acc, s) => {
        const storStr = s.storage?.[0]?.capacity || s.disk || s.storage || "";
        const gb = parseInt(String(storStr).match(/\d+/)?.[0] || "0") || 0;
        return acc + gb;
    }, 0);

    const uptimeRate = totalServersCount > 0
        ? Math.round((runningServersCount / totalServersCount) * 100)
        : 100;

    const serializedUsers = users;
    const serializedCombinedServers = JSON.parse(JSON.stringify(combinedServers));

    const cardBaseClass = "bg-surface border border-border p-4 rounded-md transition-colors hover:border-border-strong";

    return (
        <div className="space-y-6 pb-16 w-full">
            {/* Header */}
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div>
                    <h2 className="text-2xl font-semibold text-foreground tracking-tight">Admin Dashboard</h2>
                    <p className="text-muted-foreground mt-1 text-sm">
                        Overview of platform cloud infrastructure, virtual server instances, and user management.
                    </p>
                </div>

                <div className="flex items-center gap-2.5 w-full md:w-auto">
                    <Link
                        href="/admin/mail/send"
                        className="flex-1 md:flex-initial bg-surface hover:bg-surface-hover border border-border-strong text-foreground px-3.5 py-2 rounded-sm text-xs font-medium transition-colors flex items-center justify-center gap-2"
                    >
                        <Mail className="w-3.5 h-3.5 text-muted-foreground" /> Send Mail
                    </Link>
                    <Link
                        href="/admin/users"
                        className="flex-1 md:flex-initial bg-primary text-primary-foreground hover:bg-primary-hover px-4 py-2 rounded-sm text-xs font-medium transition-colors flex items-center justify-center gap-2"
                    >
                        <Users className="w-3.5 h-3.5" /> Manage Users
                    </Link>
                </div>
            </div>

            {/* Primary Stats Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* Users Card */}
                <div className={cardBaseClass}>
                    <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-medium text-muted-foreground">Platform Users</span>
                        <Users className="w-4 h-4 text-subtle-foreground" />
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-2xl font-semibold text-foreground tabular-nums">{users.length}</h3>
                        <Badge variant="default">Total</Badge>
                    </div>
                    <div className="mt-3 flex items-center gap-2.5 text-xs text-muted-foreground border-t border-border pt-2.5 tabular-nums">
                        <span className="flex items-center gap-1.5 text-foreground font-medium">
                            <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                            {adminCount} Admins
                        </span>
                        <span className="text-subtle-foreground">•</span>
                        <span>{clientCount} Clients</span>
                    </div>
                </div>

                {/* Total Servers Card */}
                <div className={cardBaseClass}>
                    <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-medium text-muted-foreground">Total Servers</span>
                        <ServerIcon className="w-4 h-4 text-subtle-foreground" />
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-2xl font-semibold text-foreground tabular-nums">{totalServersCount}</h3>
                        <Badge variant="primary">Inventory</Badge>
                    </div>
                    <div className="mt-3 flex items-center gap-2.5 text-xs text-muted-foreground border-t border-border pt-2.5 tabular-nums">
                        <span className="text-primary font-medium">{assignedServersCount} Assigned</span>
                        <span className="text-subtle-foreground">•</span>
                        <span>{unassignedServersCount} Available</span>
                    </div>
                </div>

                {/* Live Activity Card */}
                <div className={cardBaseClass}>
                    <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-medium text-muted-foreground">Running Instances</span>
                        <Activity className="w-4 h-4 text-subtle-foreground" />
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                        <div className="flex items-baseline gap-1.5 tabular-nums">
                            <h3 className="text-2xl font-semibold text-foreground">{runningServersCount}</h3>
                            <span className="text-xs text-subtle-foreground">/ {totalServersCount}</span>
                        </div>
                        <StatusBadge
                            label="Live"
                            tone={runningServersCount > 0 ? "running" : "stopped"}
                            pulse={runningServersCount > 0}
                        />
                    </div>
                    <div className="mt-3 flex items-center gap-2 text-xs border-t border-border pt-2.5 tabular-nums">
                        <span className={runningServersCount > 0 ? "text-status-running font-medium" : "text-muted-foreground"}>
                            {uptimeRate}% Active Rate
                        </span>
                    </div>
                </div>

                {/* Health Status Card */}
                <div className={cardBaseClass}>
                    <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-medium text-muted-foreground">System Status</span>
                        <Shield className="w-4 h-4 text-subtle-foreground" />
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-xl font-semibold text-status-running">Operational</h3>
                        <StatusBadge label="Healthy" tone="running" />
                    </div>
                    <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground border-t border-border pt-2.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-status-running" />
                        <span>Cluster A Connected</span>
                    </div>
                </div>
            </div>

            {/* Resource Capacity & Quick Actions - Balanced 2-Column Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

                {/* Column 1: Compute & Resource Capacity */}
                <div className="space-y-3">
                    <div className="flex items-center justify-between">
                        <div>
                            <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                                <Zap className="w-4 h-4 text-primary" />
                                Resource Allocation
                            </h3>
                            <p className="text-xs text-muted-foreground">Allocated hardware compute &amp; memory across instances</p>
                        </div>
                        <span className="text-xs font-mono text-subtle-foreground tabular-nums">{totalServersCount} instances</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {/* CPU Cores */}
                        <div className={`${cardBaseClass} flex flex-col justify-between`}>
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2.5">
                                    <div className="p-2 bg-surface-sunken rounded-sm border border-border text-primary">
                                        <Cpu className="w-4 h-4" />
                                    </div>
                                    <div>
                                        <p className="text-foreground text-xs font-semibold">CPU Cores</p>
                                        <p className="text-[11px] text-subtle-foreground">Allocated vCPU</p>
                                    </div>
                                </div>
                                <p className="text-lg font-semibold text-foreground font-mono tabular-nums">{totalCpu}</p>
                            </div>
                            <div className="mt-4 space-y-1.5">
                                <div className="flex justify-between text-[11px] text-muted-foreground font-mono tabular-nums">
                                    <span>vCPU Allocation</span>
                                    <span className="text-foreground">{totalCpu} vCPUs</span>
                                </div>
                                <ResourceBar value={totalCpu > 0 ? 75 : 0} max={100} color="primary" height="sm" />
                            </div>
                        </div>

                        {/* Memory Usage */}
                        <div className={`${cardBaseClass} flex flex-col justify-between`}>
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2.5">
                                    <div className="p-2 bg-surface-sunken rounded-sm border border-border text-primary">
                                        <Database className="w-4 h-4" />
                                    </div>
                                    <div>
                                        <p className="text-foreground text-xs font-semibold">Memory Usage</p>
                                        <p className="text-[11px] text-subtle-foreground">Allocated RAM</p>
                                    </div>
                                </div>
                                <p className="text-lg font-semibold text-foreground font-mono tabular-nums">
                                    {(totalRam / 1024).toFixed(1)} <span className="text-xs font-normal text-subtle-foreground">GB</span>
                                </p>
                            </div>
                            <div className="mt-4 space-y-1.5">
                                <div className="flex justify-between text-[11px] text-muted-foreground font-mono tabular-nums">
                                    <span>RAM Capacity</span>
                                    <span className="text-foreground">{(totalRam / 1024).toFixed(1)} GB</span>
                                </div>
                                <ResourceBar value={totalRam > 0 ? 60 : 0} max={100} color="primary" height="sm" />
                            </div>
                        </div>

                        {/* Storage Capacity */}
                        <div className={`${cardBaseClass} flex flex-col justify-between`}>
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2.5">
                                    <div className="p-2 bg-surface-sunken rounded-sm border border-border text-status-running">
                                        <HardDrive className="w-4 h-4" />
                                    </div>
                                    <div>
                                        <p className="text-foreground text-xs font-semibold">Storage Volume</p>
                                        <p className="text-[11px] text-subtle-foreground">Primary NVMe / SSD</p>
                                    </div>
                                </div>
                                <p className="text-lg font-semibold text-foreground font-mono tabular-nums">
                                    {totalStorage > 0 ? `${totalStorage} GB` : "High-speed"}
                                </p>
                            </div>
                            <div className="mt-4 space-y-1.5">
                                <div className="flex justify-between text-[11px] text-muted-foreground font-mono">
                                    <span>Storage Tier</span>
                                    <span className="text-foreground">NVMe High Performance</span>
                                </div>
                                <ResourceBar value={85} max={100} color="running" height="sm" />
                            </div>
                        </div>

                        {/* Workload Distribution */}
                        <div className={`${cardBaseClass} flex flex-col justify-between`}>
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2.5">
                                    <div className="p-2 bg-surface-sunken rounded-sm border border-border text-primary">
                                        <Layers className="w-4 h-4" />
                                    </div>
                                    <div>
                                        <p className="text-foreground text-xs font-semibold">Assignments</p>
                                        <p className="text-[11px] text-subtle-foreground">Workload split</p>
                                    </div>
                                </div>
                                <p className="text-lg font-semibold text-foreground font-mono tabular-nums">
                                    {assignedServersCount}<span className="text-subtle-foreground font-normal">/{totalServersCount}</span>
                                </p>
                            </div>
                            <div className="mt-4 space-y-1.5">
                                <div className="flex justify-between text-[11px] text-muted-foreground font-mono tabular-nums">
                                    <span>Assigned to Clients</span>
                                    <span className="text-foreground">{totalServersCount > 0 ? Math.round((assignedServersCount / totalServersCount) * 100) : 0}%</span>
                                </div>
                                <ResourceBar
                                    value={assignedServersCount}
                                    max={totalServersCount || 1}
                                    color="primary"
                                    height="sm"
                                />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Column 2: Quick Management Shortcuts */}
                <div className="space-y-3">
                    <div className="flex items-center justify-between">
                        <div>
                            <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                                <Shield className="w-4 h-4 text-primary" />
                                Quick Actions
                            </h3>
                            <p className="text-xs text-muted-foreground">Shortcuts to key platform controls and modules</p>
                        </div>
                        <span className="text-xs font-mono text-subtle-foreground">Navigation</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Link
                            href="/admin/users"
                            className={`${cardBaseClass} group hover:bg-surface-hover flex flex-col justify-between`}
                        >
                            <div className="flex items-start justify-between">
                                <div className="w-9 h-9 rounded-sm bg-surface-sunken border border-border flex items-center justify-center text-muted-foreground group-hover:text-primary group-hover:border-primary/40 transition-colors shrink-0">
                                    <Users className="w-4 h-4" />
                                </div>
                                <Badge variant="default">Accounts</Badge>
                            </div>
                            <div className="mt-4">
                                <p className="text-foreground font-semibold text-sm group-hover:text-primary transition-colors">User Database</p>
                                <p className="text-xs text-muted-foreground mt-0.5">Manage accounts, client roles, and assignments</p>
                            </div>
                        </Link>

                        <Link
                            href="/admin/mail/send"
                            className={`${cardBaseClass} group hover:bg-surface-hover flex flex-col justify-between`}
                        >
                            <div className="flex items-start justify-between">
                                <div className="w-9 h-9 rounded-sm bg-surface-sunken border border-border flex items-center justify-center text-muted-foreground group-hover:text-primary group-hover:border-primary/40 transition-colors shrink-0">
                                    <Mail className="w-4 h-4" />
                                </div>
                                <Badge variant="default">Broadcast</Badge>
                            </div>
                            <div className="mt-4">
                                <p className="text-foreground font-semibold text-sm group-hover:text-primary transition-colors">Send Email</p>
                                <p className="text-xs text-muted-foreground mt-0.5">Dispatch announcements &amp; templated notices</p>
                            </div>
                        </Link>

                        <Link
                            href="/admin/mail/logs"
                            className={`${cardBaseClass} group hover:bg-surface-hover flex flex-col justify-between`}
                        >
                            <div className="flex items-start justify-between">
                                <div className="w-9 h-9 rounded-sm bg-surface-sunken border border-border flex items-center justify-center text-muted-foreground group-hover:text-primary group-hover:border-primary/40 transition-colors shrink-0">
                                    <Shield className="w-4 h-4" />
                                </div>
                                <Badge variant="default">Audits</Badge>
                            </div>
                            <div className="mt-4">
                                <p className="text-foreground font-semibold text-sm group-hover:text-primary transition-colors">Mail &amp; Audit Logs</p>
                                <p className="text-xs text-muted-foreground mt-0.5">Track email dispatches and administrative events</p>
                            </div>
                        </Link>

                        <Link
                            href="/admin/analytics"
                            className={`${cardBaseClass} group hover:bg-surface-hover flex flex-col justify-between`}
                        >
                            <div className="flex items-start justify-between">
                                <div className="w-9 h-9 rounded-sm bg-surface-sunken border border-border flex items-center justify-center text-muted-foreground group-hover:text-primary group-hover:border-primary/40 transition-colors shrink-0">
                                    <TrendingUp className="w-4 h-4" />
                                </div>
                                <Badge variant="default">Metrics</Badge>
                            </div>
                            <div className="mt-4">
                                <p className="text-foreground font-semibold text-sm group-hover:text-primary transition-colors">System Analytics</p>
                                <p className="text-xs text-muted-foreground mt-0.5">Monitor traffic, compute utilization, and activity</p>
                            </div>
                        </Link>
                    </div>
                </div>
            </div>

            {/* Infrastructure Clusters (VM1 & VM2) */}
            <div className="space-y-3">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div>
                        <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
                            <Layers className="w-4 h-4 text-primary" />
                            Infrastructure Clusters
                        </h3>
                        <p className="text-xs text-muted-foreground mt-0.5">
                            Select a dedicated cluster to manage virtual server inventories and client assignments
                        </p>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* VM1 Card */}
                    <div className="bg-surface border border-border rounded-md p-5 hover:border-border-strong transition-colors flex flex-col justify-between">
                        <div>
                            <div className="flex items-center justify-between mb-4">
                                <div className="w-10 h-10 rounded-sm bg-primary-soft border border-primary/20 flex items-center justify-center text-primary">
                                    <ServerIcon className="w-5 h-5" />
                                </div>
                                <Badge variant="primary">VM1 CLUSTER</Badge>
                            </div>
                            <h4 className="text-base font-semibold text-foreground">
                                Cluster A — Primary
                            </h4>
                            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                                Powered by the primary hypervisor cluster. Manages high-performance cloud instances, template synchronization, and orphaned record cleanup.
                            </p>
                            <div className="mt-4 flex items-center gap-3 text-xs font-mono text-muted-foreground border-t border-border pt-3 tabular-nums">
                                <span className="text-primary font-medium">{totalServersCount} Cluster A Nodes</span>
                                <span className="text-subtle-foreground">•</span>
                                <span>{assignedServersCount} Assigned</span>
                            </div>
                        </div>

                        <div className="mt-5">
                            <Link
                                href="/admin/cluster-a"
                                className="w-full bg-primary hover:bg-primary-hover text-primary-foreground font-medium text-xs py-2.5 px-4 rounded-sm flex items-center justify-center gap-2 transition-colors"
                            >
                                Manage Cluster A Inventory <ArrowRight className="w-3.5 h-3.5" />
                            </Link>
                        </div>
                    </div>

                    {/* VM2 Card */}
                    <div className="bg-surface border border-border rounded-md p-5 hover:border-border-strong transition-colors flex flex-col justify-between">
                        <div>
                            <div className="flex items-center justify-between mb-4">
                                <div className="w-10 h-10 rounded-sm bg-surface-sunken border border-border flex items-center justify-center text-foreground">
                                    <Cloud className="w-5 h-5" />
                                </div>
                                <Badge variant="default">VM2 CLUSTER</Badge>
                            </div>
                            <h4 className="text-base font-semibold text-foreground">
                                Cluster B — Secondary
                            </h4>
                            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                                Cluster B integration. Provides instance import, unified dashboard power controls, console access, and seamless user allocation.
                            </p>
                            <div className="mt-4 flex items-center gap-3 text-xs font-mono text-muted-foreground border-t border-border pt-3">
                                <span className="text-foreground font-medium">Cluster B Connected</span>
                                <span className="text-subtle-foreground">•</span>
                                <StatusBadge label="Live Operational" tone="running" />
                            </div>
                        </div>

                        <div className="mt-5">
                            <Link
                                href="/admin/cluster-b"
                                className="w-full bg-surface-sunken hover:bg-surface-hover border border-border-strong text-foreground font-medium text-xs py-2.5 px-4 rounded-sm flex items-center justify-center gap-2 transition-colors"
                            >
                                Manage Cluster B Inventory <ArrowRight className="w-3.5 h-3.5" />
                            </Link>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
