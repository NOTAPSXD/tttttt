import { connectDB, User, Server } from "@/lib/db";
import { getAdapter } from "@/lib/providers";
import { isAdmin, normalizeRole } from "@/lib/permissions";
import { Cloud, Server as ServerIcon, Cpu, Database, HardDrive, ArrowLeft, Zap, Shield, CheckCircle2, Globe, ExternalLink } from "lucide-react";
import Link from "next/link";
import ServerAssigner from "@/app/components/ServerAssigner";
import VisiHostImporter from "@/app/components/VisiHostImporter";

export default async function Vm2VisiHostPage() {
    await connectDB();

    // 1. Users for assigner modal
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

    // 2. DB assignments for Virtualizor / VisiHost Cloud
    let dbServers: any[] = [];
    try {
        const rawDbServers = await Server.find({ providerType: "virtualizor" }).populate("ownerId").lean();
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

    // 3. Provider catalog (Virtualizor upstream)
    let visihostServers: any[] = [];
    try {
        const adapter = getAdapter("virtualizor");
        visihostServers = (await adapter.listUpstream()) || [];
    } catch (e: any) {
        console.warn("[vm2] VisiHost Cloud upstream catalog unavailable:", e?.message || e);
    }

    // 4. Merge provider catalog with DB assignments
    const dbServerMap = new Map(
        dbServers.map((s: any) => [s.providerServerId, s])
    );

    const combinedServers = visihostServers.map((atx: any) => {
        const db = dbServerMap.get(atx.id);
        return {
            ...atx,
            assignedTo: db?.user || null,
            localId: db?.id || null,
            renewalDate: db?.renewalDate || null,
        };
    });

    const totalServersCount = visihostServers.length;
    const assignedServersCount = combinedServers.filter((s: any) => s.assignedTo).length;
    const unassignedServersCount = Math.max(0, totalServersCount - assignedServersCount);
    const runningServersCount = combinedServers.filter(
        (s: any) => s.state?.running === true || s.status === "RUNNING"
    ).length;

    const totalCpu = visihostServers.reduce(
        (acc, s) => acc + (parseInt(String(s.cores || s.cpu || "1").match(/\d+/)?.[0] || "1") || 1),
        0
    );
    const totalRam = visihostServers.reduce(
        (acc, s) => acc + (parseInt(String(s.ram || s.memory || "1024").match(/\d+/)?.[0] || "1024") || 1024),
        0
    );

    const serializedUsers = users;
    const serializedCombinedServers = JSON.parse(JSON.stringify(combinedServers));

    const cardBaseClass = "bg-[var(--bg-canvas)] border border-zinc-800 p-5 rounded-[6px] transition-all duration-300 hover:border-zinc-700";

    return (
        <div className="space-y-8 animate-slide-up pb-16 w-full">
            {/* Breadcrumb & Header */}
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div>
                    <div className="flex items-center gap-2 mb-2">
                        <Link
                            href="/admin"
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-white transition-colors"
                        >
                            <ArrowLeft className="w-3.5 h-3.5" /> Back to Overview
                        </Link>
                        <span className="text-zinc-600">•</span>
                        <span className="text-xs font-mono text-purple-400 font-semibold px-2 py-0.5 rounded bg-purple-950/40 border border-purple-900/50">
                            CLUSTER VM2
                        </span>
                    </div>
                    <h2 className="text-3xl md:text-4xl font-bold text-white tracking-tight flex items-center gap-3">
                        <Cloud className="w-8 h-8 text-purple-400" />
                        VM2 — VisiHost Cloud Infrastructure
                    </h2>
                    <p className="text-zinc-400 mt-1.5 text-sm md:text-base">
                        Virtualizor cloud virtualization platform, instance orchestration, and client assignments.
                    </p>
                </div>

                <div className="flex items-center gap-3 w-full md:w-auto">
                    <a
                        href="https://vps.visihost.in:4083"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 hover:text-white px-4 py-2.5 rounded-[4px] text-sm font-semibold transition-all flex items-center justify-center gap-2"
                    >
                        <Globe className="w-4 h-4 text-purple-400" />
                        VisiHost Panel <ExternalLink className="w-3.5 h-3.5 text-zinc-500" />
                    </a>
                    <Link
                        href="/admin/vm1"
                        className="bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 hover:text-white px-4 py-2.5 rounded-[4px] text-sm font-semibold transition-all flex items-center justify-center gap-2"
                    >
                        Switch to VM1 (Aspire) &rarr;
                    </Link>
                </div>
            </div>

            {/* Top Stat Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className={cardBaseClass}>
                    <div className="flex items-center justify-between mb-3">
                        <div className="w-10 h-10 rounded-[4px] bg-zinc-900 flex items-center justify-center border border-zinc-800 text-purple-400">
                            <Cloud className="w-5 h-5" />
                        </div>
                        <span className="text-xs font-bold px-2.5 py-1 rounded-md bg-purple-950/40 border border-purple-900/60 text-purple-400">
                            Virtualizor
                        </span>
                    </div>
                    <p className="text-xs text-zinc-500 font-semibold uppercase tracking-wider">VisiHost VPS Total</p>
                    <h3 className="text-3xl font-bold text-white mt-1">{totalServersCount}</h3>
                    <div className="mt-3 flex items-center gap-2 text-xs text-zinc-400 border-t border-zinc-800/60 pt-3">
                        <span className="text-purple-400 font-semibold">{assignedServersCount} Assigned</span>
                        <span className="text-zinc-600">•</span>
                        <span>{unassignedServersCount} Available</span>
                    </div>
                </div>

                <div className={cardBaseClass}>
                    <div className="flex items-center justify-between mb-3">
                        <div className="w-10 h-10 rounded-[4px] bg-zinc-900 flex items-center justify-center border border-zinc-800 text-emerald-400">
                            <Zap className="w-5 h-5" />
                        </div>
                        <span className="text-xs font-bold px-2.5 py-1 rounded-md bg-emerald-950/40 border border-emerald-900/60 text-emerald-400">
                            Connected
                        </span>
                    </div>
                    <p className="text-xs text-zinc-500 font-semibold uppercase tracking-wider">API Connection</p>
                    <h3 className="text-2xl font-bold text-emerald-400 mt-1">Operational</h3>
                    <div className="mt-3 flex items-center gap-2 text-xs text-zinc-400 border-t border-zinc-800/60 pt-3">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        <span>vps.visihost.in:4083</span>
                    </div>
                </div>

                <div className={cardBaseClass}>
                    <div className="flex items-center justify-between mb-3">
                        <div className="w-10 h-10 rounded-[4px] bg-zinc-900 flex items-center justify-center border border-zinc-800 text-amber-400">
                            <Cpu className="w-5 h-5" />
                        </div>
                        <span className="text-xs font-bold px-2.5 py-1 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-400">
                            Compute
                        </span>
                    </div>
                    <p className="text-xs text-zinc-500 font-semibold uppercase tracking-wider">Virtual Cores</p>
                    <h3 className="text-3xl font-bold text-white mt-1">{totalCpu} <span className="text-sm font-normal text-zinc-500">Cores</span></h3>
                    <div className="mt-3 flex items-center gap-2 text-xs text-zinc-500 border-t border-zinc-800/60 pt-3">
                        <span>KVM Dedicated Slices</span>
                    </div>
                </div>

                <div className={cardBaseClass}>
                    <div className="flex items-center justify-between mb-3">
                        <div className="w-10 h-10 rounded-[4px] bg-zinc-900 flex items-center justify-center border border-zinc-800 text-blue-400">
                            <Database className="w-5 h-5" />
                        </div>
                        <span className="text-xs font-bold px-2.5 py-1 rounded-md bg-zinc-900 border border-zinc-800 text-zinc-400">
                            Memory
                        </span>
                    </div>
                    <p className="text-xs text-zinc-500 font-semibold uppercase tracking-wider">Allocated RAM</p>
                    <h3 className="text-3xl font-bold text-white mt-1">{(totalRam / 1024).toFixed(1)} <span className="text-sm font-normal text-zinc-500">GB</span></h3>
                    <div className="mt-3 flex items-center gap-2 text-xs text-zinc-500 border-t border-zinc-800/60 pt-3">
                        <span>VisiHost Cloud Hypervisors</span>
                    </div>
                </div>
            </div>

            {/* SVS Importer Card */}
            <VisiHostImporter />

            {/* Inventory & Assigner Table */}
            <div className="space-y-4">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div>
                        <h3 className="text-xl font-bold text-white flex items-center gap-2.5">
                            <Cloud className="w-5 h-5 text-purple-400" />
                            VM2 Master Server Inventory (VisiHost Cloud)
                        </h3>
                        <p className="text-xs text-zinc-400 mt-1">
                            Assign and manage VisiHost Cloud Virtualizor VPS instances for platform users with unified UI/UX.
                        </p>
                    </div>
                    <div className="flex gap-2 text-xs font-mono">
                        <div className="px-3 py-1.5 rounded-[4px] bg-zinc-900 border border-zinc-800 text-purple-400 font-semibold flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-purple-400" />
                            {assignedServersCount} ASSIGNED
                        </div>
                        <div className="px-3 py-1.5 rounded-[4px] bg-zinc-900 border border-zinc-800 text-zinc-400 font-semibold flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-zinc-500" />
                            {unassignedServersCount} AVAILABLE
                        </div>
                    </div>
                </div>

                <ServerAssigner
                    servers={serializedCombinedServers}
                    users={serializedUsers}
                    providerType="virtualizor"
                />
            </div>
        </div>
    );
}
