import { connectDB, Server, SyncRun, TrafficBucket } from "@/lib/db";
import { getAdapter } from "@/lib/providers";
import { logAudit, ActorRef } from "@/lib/audit";
import { resolveServerStatus } from "@/lib/status";
import { backfillServerLocations } from "@/lib/location";
import { pools, reconcile, withSyncLock } from "./reconcile";
import { invalidateClientCache } from "./client-data";

export interface SyncCounts {
    total: number;
    mappedActive: number;
    unassigned: number;
    orphaned: number;
    manual: number;
}

export interface SyncResults {
    added: number;
    updated: number;
    missing: number;
    unassigned: number;
    orphaned: number;
    plan: string[];
    errors: string[];
}

export interface SyncOutcome {
    ok: boolean;
    status: number;
    error?: string;
    dryRun?: boolean;
    results?: SyncResults;
    runId?: string | null;
}

const dayPeriod = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * Record a traffic sample into the daily (and hourly) bucket via $inc upsert.
 * Kept here so the background sync job and dashboard share one path.
 */
export async function recordTrafficSample(
    serverId: string,
    totalBytes: number,
    rxBytes: number,
    txBytes: number,
): Promise<void> {
    if (!serverId || totalBytes <= 0) return;
    await connectDB();
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const hourStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours());
    const day = dayPeriod(now);
    const hour = `${day}-${String(now.getHours()).padStart(2, "0")}`;

    await Promise.all([
        TrafficBucket.updateOne(
            { serverId, bucket: "day", period: day },
            { $setOnInsert: { start: startOfDay }, $max: { total: totalBytes, rx: rxBytes, tx: txBytes } },
            { upsert: true },
        ),
        TrafficBucket.updateOne(
            { serverId, bucket: "hour", period: hour },
            { $setOnInsert: { start: hourStart }, $max: { total: totalBytes, rx: rxBytes, tx: txBytes } },
            { upsert: true },
        ),
    ]).catch((e) => console.error("recordTrafficSample error:", e));
}

type SyncInput = { actor?: ActorRef; ip?: string; dryRun?: boolean; scheduled?: boolean };
export async function runSync(input: SyncInput = {}): Promise<SyncOutcome> {
    await connectDB();
    if (input.dryRun) return executeSync(input);
    const result = await withSyncLock(() => executeSync(input), input.scheduled);
    return (
        result ?? {
            ok: false,
            status: 409,
            error: "Another sync is running or this interval has already run.",
        }
    );
}

async function executeSync(input: SyncInput): Promise<SyncOutcome> {
    const dryRun = !!input.dryRun;
    const startedAt = new Date();
    const now = startedAt;
    const usableSession = !dryRun;
    const results: SyncResults = {
        added: 0,
        updated: 0,
        missing: 0,
        unassigned: 0,
        orphaned: 0,
        plan: [],
        errors: [],
    };
    const writes: Promise<void>[] = [];
    try {
        const counts = await Promise.all(
            (Object.keys(pools) as (keyof typeof pools)[]).map(async (pool) => {
                try {
                    return await reconcile(pool, results, input.actor || {}, dryRun, now);
                } catch {
                    results.errors.push(pool + ": inventory unavailable. No removals recorded.");
                    return null;
                }
            }),
        );
        const failed = counts.every((c) => c === null);
        if (!dryRun) invalidateClientCache();
        // Manual (health-check) hosts: refresh their last-known status.
        const manualServers = await Server.find({ providerType: "manual" })
            .select("providerServerId ip status statusCheckedAt")
            .lean();

        for (const m of manualServers) {
            try {
                const manual = getAdapter("manual");
                const state = await manual.getState(m.providerServerId);
                const label = resolveServerStatus({
                    providerType: "manual",
                    state,
                    cachedStatus: m.status,
                }).label;
                if (label !== m.status) {
                    results.updated += 1;
                    if (usableSession) {
                        writes.push(
                            Server.updateOne(
                                { _id: m._id },
                                { $set: { status: label, statusCheckedAt: now, lastSyncedAt: now } },
                            ).then(() => undefined),
                        );
                    }
                }
            } catch (e) {
                results.errors.push(`manual:${m.providerServerId}: ${(e as Error).message}`);
            }
        }

        await Promise.all(writes);

        // Fill in any server the provider did not place (and any manual/
        // secondary-cluster host) from its IP address, persisting the result.
        if (!dryRun) {
            try {
                const backfill = await backfillServerLocations({ limit: 50, concurrency: 3 });
                if (backfill.errors.length > 0) {
                    results.errors.push(...backfill.errors.slice(0, 10));
                }
            } catch (e) {
                results.errors.push(`location-backfill: ${(e as Error).message}`);
            }
        }

        const [unassigned, orphaned, manualCount] = await Promise.all([
            Server.countDocuments({ ownerId: null, providerDeletedAt: null }),
            Server.countDocuments({ providerDeletedAt: { $ne: null } }),
            Server.countDocuments({ providerType: "manual" }),
        ]);
        results.unassigned = unassigned;
        results.orphaned = orphaned;

        // Persist the run summary and audit it (unless dry-run).
        if (!dryRun) {
            const run = await SyncRun.create({
                startedAt,
                finishedAt: new Date(),
                status: failed ? "failed" : "completed",
                added: results.added,
                updated: results.updated,
                missing: results.missing,
                unassigned,
                orphaned,
                errorsList: results.errors,
                totals: {
                    upstream: counts.reduce((n, c) => n + (c?.upstream || 0), 0),
                    mapped: counts.reduce((n, c) => n + (c?.mapped || 0), 0),
                    manual: manualCount,
                },
            });
            await logAudit(
                input?.actor || {},
                "SYNC_RAN",
                undefined,
                undefined,
                {
                    added: results.added,
                    updated: results.updated,
                    missing: results.missing,
                    unassigned,
                    orphaned,
                },
                { ip: input?.ip },
            );
            if (failed)
                return { ok: false, status: 503, error: "All provider inventories unavailable.", results };
            return { ok: true, status: 200, results, runId: String(run._id) };
        }

        return { ok: true, status: 200, dryRun: true, results, runId: null };
    } catch (e) {
        const message = e instanceof Error ? e.message : "Sync failed.";
        return { ok: false, status: 500, error: message };
    }
}

export async function getSyncCounts(): Promise<SyncCounts> {
    await connectDB();
    const [total, mappedActive, unassigned, orphaned, manual] = await Promise.all([
        Server.countDocuments({ providerDeletedAt: null }),
        Server.countDocuments({ ownerId: { $ne: null }, providerDeletedAt: null }),
        Server.countDocuments({ ownerId: null, providerDeletedAt: null }),
        Server.countDocuments({ providerDeletedAt: { $ne: null } }),
        Server.countDocuments({ providerType: "manual" }),
    ]);
    return { total, mappedActive, unassigned, orphaned, manual };
}

export async function listSyncRuns(limit = 25) {
    await connectDB();
    return SyncRun.find().sort({ startedAt: -1 }).limit(limit).lean();
}
