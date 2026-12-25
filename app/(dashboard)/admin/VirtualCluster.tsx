import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { notFound } from "next/navigation";
import { connectDB, User, Server } from "@/lib/db";
import { getAdapter, visihostWebAdapter } from "@/lib/providers";
import { isAdmin, normalizeRole } from "@/lib/permissions";
import { Cloud, Cpu, Database, ArrowLeft, Zap, Globe } from "lucide-react";
import Link from "next/link";
import ServerAssigner from "@/app/components/ServerAssigner";
import VmImporter from "@/app/components/VmImporter";
import { Badge, StatusBadge } from "@/app/components/ui/badge";
import { ChassisAlert } from "@/app/components/ui/chassis-alert";

export default async function ClusterPage({third}: {third: boolean}) {
    const session = await getServerSession(authOptions);
    if (!session || !isAdmin(String(session.user.role))) notFound();
    const provider = third ? 'provider_c' : 'provider_b';
    const label = third ? 'VM3' : 'VM2';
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

    // 2. DB assignments for VM2 cluster
    let dbServers: any[] = [];
    try {
        const rawDbServers = await Server.find({ providerType: { $in: third ? [provider] : [provider, "virtualizor"] } }).populate("ownerId","name email role status suspended").lean();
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
        console.error("[vm2] DB Error", e);
    }

    // 3. Upstream catalog (VM2 / VM3)
    let upstreamServers: any[] = [];
    let upstreamError: string | null = null;
    try {
        const adapter = getAdapter(provider);
        upstreamServers = (await adapter.listUpstream()) || [];
    } catch (e: any) {
        upstreamError = e?.message || "Upstream catalog unavailable.";
        console.warn("Virtual server catalog unavailable:", upstreamError);
    }

    // 3b. Merge VisiHost web-session VPSes (vps2.visihost.in) into Cluster B
    if (!third && process.env.VISIHOST_WEB_USER && process.env.VISIHOST_WEB_PASS) {
        try {
            const webRows = (await visihostWebAdapter.listUpstream()) || [];
            const seenIps = new Set(upstreamServers.map((s: any) => String(s.ip || "")).filter(Boolean));
            for (const w of webRows) {
                if (w.ip && seenIps.has(String(w.ip))) continue;
                const running = Number(w.status) === 1;
                upstreamServers.push({
                    id: `vh:${w.id}`,
                    name: w.hostname || w.ip || `VisiHost ${w.vpsid || w.id}`,
                    hostname: w.hostname || null,
                    ip: w.ip || null,
                    cores: w.cores || 1,
                    ram: w.ram || 1024,
                    disk: w.disk || null,
                    os: w.os || null,
                    status: running ? "RUNNING" : "STOPPED",
                    state: { running, status: running ? "RUNNING" : "STOPPED" },
                    source: "visihost-web",
                });
            }
            if (upstreamServers.length > 0) upstreamError = null;
        } catch (e: any) {
            if (!upstreamError) upstreamError = e?.message || "VisiHost web panel unavailable.";
            console.warn("[vm2] VisiHost web catalog unavailable:", e?.message || e);
        }
    }

    // 3c. Fallback to DB records if upstream failed so real servers never vanish as 0
    if (upstreamServers.length === 0 && dbServers.length > 0) {
        upstreamServers = dbServers.map((s: any) => ({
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
    upstreamServers = upstreamServers.filter(s=>!hidden.has(String(s.id)));
    const dbServerMap = new Map(
        dbServers.map((s: any) => [s.providerServerId, s])
    );

    const combinedServers = upstreamServers.map((atx: any) => {
        const db = dbServerMap.get(atx.id);
        return {
            ...atx,
            assignedTo: db?.user || null,
            localId: db?.id || null,
            renewalDate: db?.renewalDate || null,
        };
    });

    const totalServersCount = upstreamServers.length;
    const assignedServersCount = combinedServers.filter((s: any) => s.assignedTo).length;
    const unassignedServersCount = Math.max(0, totalServersCount - assignedServersCount);
    const runningServersCount = combinedServers.filter(
        (s: any) => s.state?.running === true || s.status === "RUNNING"
    ).length;

    const totalCpu = upstreamServers.reduce(
        (acc, s) => acc + (parseInt(String(s.cores || s.cpu || "1").match(/\d+/)?.[0] || "1") || 1),
        0
    );
    const totalRam = upstreamServers.reduce(
        (acc, s) => acc + (parseInt(String(s.ram || s.memory || "1024").match(/\d+/)?.[0] || "1024") || 1024),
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
                    title={`${third ? "Ateex Cloud" : "VisiHost"} upstream API unreachable`}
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
                        <Badge variant="default" className="font-mono">{label}</Badge>
                    </div>
                    <h2 className="text-2xl font-semibold text-foreground tracking-tight flex items-center gap-2.5">
                        <Cloud className="w-6 h-6 text-primary" />
                        {third ? "Ateex Cloud" : "VisiHost"}
                    </h2>
                    <p className="text-muted-foreground mt-1 text-sm">
                        Server inventory and customer assignments.
                    </p>
                </div>

                <div className="flex items-center gap-2.5 w-full md:w-auto">
                    <a
                        href={third ? "/admin/cluster-c" : "/admin/cluster-b"}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="bg-surface hover:bg-surface-hover border border-border-strong text-foreground px-3.5 py-2 rounded-sm text-xs font-medium transition-colors flex items-center justify-center gap-2"
                    >
                        <Globe className="w-3.5 h-3.5 text-primary" />
                        <span className="text-muted-foreground">Internal cluster</span>
                    </a>
                    <Link
                        href="/admin/cluster-a"
                        className="bg-surface hover:bg-surface-hover border border-border-strong text-foreground px-3.5 py-2 rounded-sm text-xs font-medium transition-colors flex items-center justify-center gap-2"
                    >
                        Switch to Cluster A &rarr;
                    </Link>
                </div>
            </div>

            {/* Top Stat Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className={cardBaseClass}>
                    <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-medium text-muted-foreground">{label} VPS Total</span>
                        <Cloud className="w-4 h-4 text-subtle-foreground" />
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-2xl font-semibold text-foreground tabular-nums">{totalServersCount}</h3>
                        <Badge variant="primary">{label}</Badge>
                    </div>
                    <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground border-t border-border pt-2.5 tabular-nums">
                        <span className="text-primary font-medium">{assignedServersCount} Assigned</span>
                        <span className="text-subtle-foreground">•</span>
                        <span>{unassignedServersCount} Available</span>
                    </div>
                </div>

                <div className={cardBaseClass}>
                    <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-medium text-muted-foreground">API Connection</span>
                        <Zap className="w-4 h-4 text-subtle-foreground" />
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-xl font-semibold text-foreground">{totalServersCount ? "Connected" : "No data"}</h3>
                        {totalServersCount > 0 && <StatusBadge label="Online" tone="running" pulse />}
                    </div>
                    <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground border-t border-border pt-2.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-current" />
                        <span>{label} ({runningServersCount} running)</span>
                    </div>
                </div>

                <div className={cardBaseClass}>
                    <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-medium text-muted-foreground">Virtual Cores</span>
                        <Cpu className="w-4 h-4 text-subtle-foreground" />
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-2xl font-semibold text-foreground tabular-nums">
                            {totalCpu} <span className="text-xs font-normal text-subtle-foreground">Cores</span>
                        </h3>
                        <Badge variant="default">Compute</Badge>
                    </div>
                    <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground border-t border-border pt-2.5">
                        <span>KVM Dedicated Slices</span>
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
                        <span>{label} Hypervisors</span>
                    </div>
                </div>
            </div>

            {/* SVS Importer Card */}
            <VmImporter third={third} />

            {/* Inventory & Assigner Table */}
            <div className="space-y-4">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div>
                        <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
                            <Cloud className="w-4 h-4 text-primary" />
                            {label} Server Inventory
                        </h3>
                        <p className="text-xs text-muted-foreground mt-0.5">
                            Assign and manage {label} VPS instances for platform users.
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
                    providerType={provider}
                />
            </div>
        </div>
    );
}
