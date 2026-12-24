import { publicStats } from "./public-stats";
import { connectDB, Server, User } from "@/lib/db";
import { getAdapterForServer } from "@/lib/providers";
import type { ProviderState } from "@/lib/providers";
import {
    ClientAccount,
    ClientDashboardData,
    ClientServer,
    ClientTask,
    ServerLocation,
    TrafficSummary,
    clampPercent,
    detectOs,
    flagForCountry,
    locationLabel,
    parseCpuCores,
    parseCpuPercent,
    parseMemUsedMb,
    parseMemoryMb,
    resolveServerStatus,
} from "@/lib/clientserver";
import { resolveAndPersistServerLocation, resolveLocationSync } from "@/lib/location";

// ── In-Memory Caching System for High Performance ──────────────
interface CacheEntry<T> {
    data: T;
    timestamp: number;
}

const DASHBOARD_CACHE_TTL_MS = 15_000;      // 15 seconds for aggregated dashboard
const SERVER_PAYLOAD_CACHE_TTL_MS = 20_000; // 20 seconds for upstream provider payload
const TASKS_CACHE_TTL_MS = 30_000;          // 30 seconds for tasks list
const SERVER_DETAIL_CACHE_TTL_MS = 15_000;  // 15 seconds for single server detail view

const dashboardCache = new Map<string, CacheEntry<ClientDashboardData>>();
const serverPayloadCache = new Map<string, CacheEntry<ServerProviderPayload>>();
const tasksCache = new Map<string, CacheEntry<ClientTask[]>>();
const serverDetailCache = new Map<string, CacheEntry<{ initial: ClientServer; providerServerId: string; providerType: string }>>();

export function invalidateClientCache(userId?: string, serverId?: string) {
    if (userId) {
        dashboardCache.delete(userId);
        for (const key of serverDetailCache.keys()) {
            if (key.endsWith(`:${userId}`)) {
                serverDetailCache.delete(key);
            }
        }
    }
    if (serverId) {
        serverPayloadCache.delete(serverId);
        for (const [key] of serverDetailCache.entries()) {
            if (key.startsWith(`${serverId}:`)) {
                serverDetailCache.delete(key);
            }
        }
        for (const key of tasksCache.keys()) {
            if (key.includes(serverId)) {
                tasksCache.delete(key);
            }
        }
    }
    if (!userId && !serverId) {
        dashboardCache.clear();
        serverPayloadCache.clear();
        tasksCache.clear();
        serverDetailCache.clear();
    }
}

// ── Account ──────────────────────────────────────────────────

export async function fetchClientUser(userId: string): Promise<ClientAccount | null> {
    try {
        await connectDB();
        const user = await User.findById(userId)
            .select("name email role verified verifiedIp lastLogin createdAt")
            .lean();

        if (!user) return null;

        return {
            id: String(user._id),
            name: user.name || "User",
            email: user.email || "",
            role: user.role || "CLIENT",
            verified: !!user.verified,
            lastLogin: user.lastLogin ? new Date(user.lastLogin).toISOString() : null,
            createdAt: user.createdAt ? new Date(user.createdAt).toISOString() : null,
            twoFactorEnabled: false, // 2FA lands in Phase C
        };
    } catch (e) {
        console.error("fetchClientUser error:", e);
        return null;
    }
}

// ── Provider payload: raw (legacy UI) + normalized state ─────────

export interface ServerProviderPayload {
    raw: Record<string, any> | null;
    state: ProviderState | null;
}

export async function buildServerProviderPayload(
    db: Record<string, any>,
    options?: { forceFresh?: boolean }
): Promise<ServerProviderPayload> {
    const pId = db.providerServerId ?? db._id;
    const cacheKey = `${db.providerType || "provider_a"}:${pId}`;

    if (!options?.forceFresh) {
        const cached = serverPayloadCache.get(cacheKey);
        if (cached && Date.now() - cached.timestamp < SERVER_PAYLOAD_CACHE_TTL_MS) {
            return cached.data;
        }
    }

    const adapter = getAdapterForServer(db);
    const detail = await adapter.getDetail(db.providerServerId).catch(() => null);
    const state = db.providerType === 'manual'
        ? await adapter.getState(db.providerServerId).catch(() => null)
        : detail?.state ?? null;
    const payload = { raw: detail?.raw ?? null, state };
    serverPayloadCache.set(cacheKey, { data: payload, timestamp: Date.now() });
    return payload;
}

// ── Low-level server mapping ─────────────────────────────────

function publicServer(server: ClientServer): ClientServer {
    const {providerType, ...rest} = server;
    return { ...rest, consoleAvailable: providerType === 'provider_a' || providerType === 'virtfusion', upstreamId: server.id, providerServerId: server.id };
}

function mapServer(
    db: Record<string, any>,
    payload: ServerProviderPayload,
    resolvedLocation?: ServerLocation | null
): ClientServer {
    const { raw, state } = payload;
    const status = resolveServerStatus({
        providerType: db.providerType,
        state,
        cachedStatus: db.status,
        suspended: !!db.suspended,
    });
    const os = detectOs(raw?.name || db.name, raw?.hostname || db.hostname);

    const ip = db.ip || raw?.network?.primary?.ipv4?.[0]?.address || null;
    const location = resolvedLocation ?? resolveLocationSync(db, raw);

    const cpuCores = parseCpuCores(raw?.cpu ?? db.cpu);
    const memoryTotalMb = parseMemoryMb(raw?.memory ?? db.ram);

    return {
        id: String(db._id),
        upstreamId: String(db.providerServerId),
        providerServerId: String(db.providerServerId),
        providerType: db.providerType || "provider_a",
        name: db.name || raw?.name || "Unnamed server",
        hostname: raw?.hostname || db.hostname || null,
        ip,
        location: location ? locationLabel(location.city, location.country) || null : null,
        locationFlag: location ? flagForCountry(location.countryCode || location.country) : "",
        countryCode: location?.countryCode ?? null,
        region: location?.region ?? null,
        locationSource: location?.source ?? null,
        status: status.label,
        tone: status.tone,
        suspended: !!db.suspended,
        cpuCores,
        memoryTotalMb,
        capacity: raw?.storage?.[0]?.capacity || null,
        os,
        bookmarked: !!db.bookmarked,
        created: db.createdAt ? new Date(db.createdAt).toISOString() : null,
        renewal: db.renewalDate ? new Date(db.renewalDate).toISOString() : null,
        state: state
            ? {
                status: state.status,
                running: state.running,
                cpuPct: state.cpuPct,
                cpuAvailable: state.cpuAvailable,
                memUsedMb: state.memUsedMb,
                memPct: state.memPct ?? null,
                memAvailable: state.memAvailable,
                traffic: { rx: state.traffic.rx, tx: state.traffic.tx, total: state.traffic.total },
                trafficAvailable: state.trafficAvailable ?? true,
            }
            : null,
        vfDetails: publicStats(raw),
    };
}

// ── Task mapping (defensive against provider response shapes) ─

function mapTask(raw: any, server: ClientServer): ClientTask | null {
    if (!raw) return null;
    const r: Record<string, any> = typeof raw === "object" ? raw : { reference: raw };

    const rawAction = String(r.action || r.type || r.name || r.reference || r.command || "Server task");
    const type = rawAction.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    const status = String(r.status || (r.completed ? "complete" : "unknown")).toLowerCase();
    const requestedAt = r.started || r.startedAt || r.createdAt || r.created || r.timing?.startedAt || null;
    const completedAt = r.finished || r.finishedAt || r.completedAt || r.timing?.completedAt || null;

    let duration: number | null =
        r.timing?.duration ??
        r.duration ??
        (typeof r.durationSeconds === "number" ? r.durationSeconds : null);

    if (duration == null && requestedAt && completedAt) {
        const s = new Date(requestedAt).getTime();
        const f = new Date(completedAt).getTime();
        if (!Number.isNaN(s) && !Number.isNaN(f) && f >= s) {
            duration = (f - s) / 1000;
        }
    }

    return {
        id: String(r.id || r.reference || `${server.id}-${type}-${requestedAt || Math.random().toString(36)}`),
        serverId: server.id,
        serverName: server.name,
        type,
        status,
        requestedAt: requestedAt ? new Date(requestedAt).toISOString() : null,
        durationSeconds: duration,
    };
}

export async function fetchClientTasks(
    servers: ClientServer[],
    options?: { forceFresh?: boolean }
): Promise<ClientTask[]> {
    const batches = await Promise.all(
        servers.map(async (server) => {
            if (server.providerServerId == null) return [] as ClientTask[];
            const cacheKey = `${server.providerType || "provider_a"}:${server.providerServerId}`;
            if (!options?.forceFresh) {
                const cached = tasksCache.get(cacheKey);
                if (cached && Date.now() - cached.timestamp < TASKS_CACHE_TTL_MS) {
                    return cached.data;
                }
            }
            try {
                const adapter = getAdapterForServer({ providerType: server.providerType ?? "provider_a" });
                const data = await adapter.getTasks(server.providerServerId);
                const list = Array.isArray(data) ? data : [];
                const mapped = list.map((t: any) => mapTask(t, server)).filter(Boolean) as ClientTask[];
                tasksCache.set(cacheKey, { data: mapped, timestamp: Date.now() });
                return mapped;
            } catch (e) {
                return [] as ClientTask[];
            }
        }),
    );
    return batches.flat().sort((a, b) => (b.requestedAt || "").localeCompare(a.requestedAt || ""));
}

// ── Traffic summary ──────────────────────────────────────────

function buildTrafficSummary(servers: ClientServer[]): TrafficSummary {
    let rx = 0;
    let tx = 0;
    let total = 0;
    let allowanceGb: number | null = null;

    servers.forEach((s) => {
        rx += s.state?.traffic?.rx || 0;
        tx += s.state?.traffic?.tx || 0;
        total += s.state?.traffic?.total || 0;
        const limit = s.vfDetails?.network?.primary?.limit;
        if (limit) {
            const str = String(limit).toUpperCase();
            const num = parseFloat(str);
            if (!Number.isNaN(num)) {
                allowanceGb = (allowanceGb ?? 0) + (str.includes("TB") ? num * 1024 : num);
            }
        }
    });

    const usedGb = total / (1024 * 1024 * 1024);
    return {
        rxGb: rx / (1024 * 1024 * 1024),
        txGb: tx / (1024 * 1024 * 1024),
        totalGb: usedGb,
        allowanceGb,
        percentUsed: allowanceGb ? clampPercent((usedGb / allowanceGb) * 100) : 0,
    };
}

// ── Main aggregation ─────────────────────────────────────────

export async function fetchClientDashboardData(
    userId: string,
    options?: { forceFresh?: boolean }
): Promise<ClientDashboardData | null> {
    if (!options?.forceFresh) {
        const cached = dashboardCache.get(userId);
        if (cached && Date.now() - cached.timestamp < DASHBOARD_CACHE_TTL_MS) {
            return cached.data;
        }
    }

    try {
        await connectDB();

        const [dbServers, user] = await Promise.all([
            Server.find({ ownerId: userId }).sort({ createdAt: -1 }).lean(),
            fetchClientUser(userId),
        ]);

        if (!user) return null;

        const payloads = await Promise.all(
            dbServers.map((s: any) => buildServerProviderPayload(s, options))
        );

        const servers = dbServers.map((doc: any, i: number) => mapServer(doc, payloads[i]));

        let totalCpu = 0;
        let totalRamMb = 0;
        let runningServers = 0;

        servers.forEach((s) => {
            totalCpu += s.cpuCores;
            totalRamMb += s.memoryTotalMb;
            if (s.state?.running) runningServers++;
        });

        const tasks = await fetchClientTasks(servers, options);
        const traffic = buildTrafficSummary(servers);

        const data: ClientDashboardData = {
            servers: servers.map(publicServer),
            totalCpu,
            totalRamMb,
            runningServers,
            user,
            traffic,
            tasks,
        };

        dashboardCache.set(userId, { data, timestamp: Date.now() });
        return data;
    } catch (e) {
        console.error("fetchClientDashboardData error:", e);
        const stale = dashboardCache.get(userId);
        if (stale && !options?.forceFresh) return stale.data;
        return null;
    }
}

// ── Single-server record for the detail page ─────────────────

export async function fetchClientServer(
    docId: string,
    userId: string,
    options?: { forceFresh?: boolean }
) {
    const cacheKey = `${docId}:${userId}`;
    if (!options?.forceFresh) {
        const cached = serverDetailCache.get(cacheKey);
        if (cached && Date.now() - cached.timestamp < SERVER_DETAIL_CACHE_TTL_MS) {
            return cached.data;
        }
    }

    await connectDB();
    const doc: any = await Server.findOne({ _id: docId, ownerId: userId }).lean();
    if (!doc) return null;
    const payload = await buildServerProviderPayload(doc, options);
    // Opening a server detail page always corrects a missing/stale location
    // and persists the result on the Server document.
    const location = await resolveAndPersistServerLocation(doc, payload.raw);
    const initial = publicServer(mapServer(doc, payload, location));
    const result = { initial, providerServerId: doc.providerServerId!, providerType: doc.providerType! };

    serverDetailCache.set(cacheKey, { data: result, timestamp: Date.now() });
    return result;
}

export { mapServer };