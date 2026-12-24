import { randomUUID } from "node:crypto";
import { isIP } from "node:net";
import {
    Server,
    ServerAssignment,
    ServerShare,
    Volume,
    Snapshot,
    FirewallRule,
    TrafficBucket,
    Task,
} from "./db";
import { logAudit, withTransaction, type ActorRef } from "./audit";
import { clusterAAdapter, clusterBAdapter, clusterCAdapter, ProviderError } from "./providers";
import { decision, type Evidence, SYNC_INTERVAL } from "./removal-policy";
import type { SyncResults } from "./sync";
import { invalidateClientCache } from "./client-data";

export const pools = {
    provider_a: ["provider_a", "virtfusion"],
    provider_b: ["provider_b", "virtualizor"],
    provider_c: ["provider_c"],
};
type Pool = keyof typeof pools;
type Row = import("./models").IServer;
type Catalog = Map<string, any>;
const adapters = { provider_a: clusterAAdapter, provider_b: clusterBAdapter, provider_c: clusterCAdapter };

export async function withSyncLock<T>(task: () => Promise<T>, scheduled = false) {
    const lock = Server.db.collection<{ _id: string; until: Date; token: string; next?: Date }>(
        "panel_sync_lock",
    );
    const token = randomUUID();
    const now = new Date();
    try {
        await lock.updateOne(
            {
                _id: "inventory",
                until: { $lte: now },
                ...(scheduled ? { $or: [{ next: { $exists: false } }, { next: { $lte: now } }] } : {}),
            },
            {
                $set: {
                    token,
                    until: new Date(+now + 15 * 60000),
                    ...(scheduled ? { next: new Date(+now + SYNC_INTERVAL - 5000) } : {}),
                },
            },
            { upsert: true },
        );
    } catch (e) {
        if ((e as { code?: number }).code === 11000) return null;
        throw e;
    }
    const beat = setInterval(
        () =>
            void lock
                .updateOne(
                    { _id: "inventory", token },
                    { $set: { until: new Date(Date.now() + 15 * 60000) } },
                )
                .catch(() => {}),
        60000,
    );
    try {
        return await task();
    } finally {
        clearInterval(beat);
        await lock.updateOne({ _id: "inventory", token }, { $set: { until: new Date(0) } });
    }
}

async function catalog(pool: Pool): Promise<Catalog> {
    if (pool === "provider_a") {
        const list = await clusterAAdapter.listUpstream();
        return new Map(list.map((item) => [String(item.id), item]));
    }
    return new Map((await adapters[pool].inventoryIds()).map((id) => [id, null]));
}

function evidence(raw: any): Evidence {
    const ip = raw.ip || raw.network?.primary?.ipv4?.[0]?.address;
    const host = raw.hostname || raw.name;
    const uuid = raw.uuid || raw.server_uuid;
    return {
        ip: typeof ip === "string" && isIP(ip) ? ip : null,
        host: typeof host === "string" ? host.trim().toLowerCase() : null,
        uuid:
            typeof uuid === "string" && /^[a-f0-9-]{24,64}$/i.test(uuid) && !/^[0-]+$/.test(uuid)
                ? uuid.toLowerCase()
                : null,
        name: String(raw.name || host || "Server"),
        status: raw.state?.running === true ? "RUNNING" : raw.state?.running === false ? "STOPPED" : null,
    };
}

// Absence requires a successful inventory AND an explicit not-found detail.
// Empty, malformed or unauthorised detail responses are inconclusive.
async function inspect(pool: Pool, id: string, items: Catalog, force = false): Promise<Evidence | null> {
    const validId = pool === "provider_c" ? /^c:[1-9]\d*$/ : pool === "provider_b" ? /^(?:b:)?[1-9]\d*$/ : /^[1-9]\d*$/;
    if (!validId.test(id)) throw new Error("Invalid inventory reference");
    if (pool === "provider_a" && items.has(id) && !force) return evidence(items.get(id));
    let raw;
    try {
        raw =
            pool === "provider_a"
                ? await clusterAAdapter.getUpstream(id)
                : await adapters[pool].getUpstream(id, false);
    } catch (e) {
        if (!items.has(id) && e instanceof ProviderError && e.code === "NOT_FOUND") return null;
        throw e;
    }
    if (!raw && pool === "provider_a" && !items.has(id)) return null;
    if (
        !raw ||
        String(raw.id) !== id ||
        (pool !== "provider_a" && !raw.verifiedId && (!items.has(id) || force))
    )
        throw new Error("Unconfirmed provider response");
    return evidence(raw);
}

async function purge(row: Row, actor: ActorRef) {
    const id = row._id;
    const result = await withTransaction(async (session) => {
        const opts = session ? { session } : {};
        const removed = await Server.deleteOne(
            {
                _id: id,
                providerDeletedAt: row.providerDeletedAt,
                updatedAt: row.updatedAt,
                ownerId: row.ownerId,
            },
            opts,
        );
        if (!removed.deletedCount) throw new Error("Record changed");
        await ServerAssignment.updateMany({ serverId: id, active: true }, { $set: { active: false } }, opts);
        for (const model of [
            ServerShare,
            Volume,
            Snapshot,
            FirewallRule,
            TrafficBucket,
            Task,
        ] as import("mongoose").Model<any>[]) {
            await model.deleteMany({ serverId: id }, opts);
        }
        await logAudit(
            actor,
            "SERVER_ARCHIVE_PURGED",
            { type: "server", id: String(id), name: row.name },
            { ownerId: row.ownerId, provider: row.providerType, ref: row.providerServerId },
            undefined,
            { session },
        );
    });
    if (!result.ok) throw new Error("Cleanup failed");
    invalidateClientCache();
}

type Action = "sync" | "recheck" | "restore" | "delete";
async function apply(
    row: Row,
    current: Evidence | null,
    now: Date,
    actor: ActorRef,
    action: Action,
    dry = false,
) {
    let state = decision(row, current, now, action === "restore");
    if (action === "restore" && state !== "restore") return "blocked";
    if (action === "delete") {
        if (current || !row.providerDeletedAt || !row.archiveConfirmedAt || row.identityReview)
            return "blocked";
        state = "purge";
    }
    if (action === "recheck" && !current) return "absent";
    if (action === "recheck" && current && decision(row, current, now, true) === "restore") return "verified";
    if (dry || state === "waiting") return state;
    if (state === "purge") {
        await purge(row, actor);
        return state;
    }
    const patch: Record<string, unknown> = { lastSyncedAt: now };
    if (state === "archive" || state === "verify") {
        Object.assign(patch, {
            missingChecks: Math.min(3, (row.missingChecks || 0) + 1),
            missingSince: row.missingSince || now,
            lastMissAt: now,
            status: "UNKNOWN",
        });
        if (state === "archive")
            Object.assign(patch, {
                providerDeletedAt: row.providerDeletedAt || now,
                archiveConfirmedAt: row.archiveConfirmedAt || now,
            });
    } else if (state === "review") {
        Object.assign(patch, {
            identityReview: true,
            providerDeletedAt: row.providerDeletedAt || now,
            missingSince: row.missingSince || now,
            missingChecks: 0,
            lastMissAt: null,
            archiveConfirmedAt: null,
            status: "UNKNOWN",
        });
    } else if (current) {
        Object.assign(patch, {
            providerDeletedAt: null,
            missingSince: null,
            lastMissAt: null,
            missingChecks: 0,
            identityReview: false,
            archiveConfirmedAt: null,
            lastSeenAt: now,
            upstreamUuid: current.uuid || row.upstreamUuid,
            upstreamHost: current.host || row.upstreamHost,
        });
        if (current.status) Object.assign(patch, { status: current.status, statusCheckedAt: now });
        if (current.ip) Object.assign(patch, { ip: current.ip, ipLower: current.ip.toLowerCase() });
    }
    const saved = await Server.updateOne(
        { _id: row._id, updatedAt: row.updatedAt, ownerId: row.ownerId },
        { $set: patch },
    );
    if (!saved.matchedCount) return "changed";
    if (
        state === "restore" ||
        (state === "archive" && !row.archiveConfirmedAt) ||
        (state === "review" && !row.identityReview)
    ) {
        invalidateClientCache();
        await logAudit(
            actor,
            "SERVER_" + state.toUpperCase(),
            { id: String(row._id), type: "server", name: row.name },
            { owner: row.ownerId },
            { provider: row.providerType, ref: row.providerServerId },
        );
    }
    return state;
}

async function parallel<T>(values: T[], fn: (item: T) => Promise<void>) {
    const queue = values.values();
    await Promise.all(
        Array.from({ length: 5 }, async () => {
            for (const value of queue) await fn(value);
        }),
    );
}

export async function reconcile(pool: Pool, results: SyncResults, actor: ActorRef, dry: boolean, now: Date) {
    const items = await catalog(pool);
    const rows = await Server.find({ providerType: { $in: pools[pool] } }).exec();
    const existing = new Map(rows.map((row) => [row.providerServerId, row]));
    const ids = new Set([...items.keys(), ...existing.keys()]);
    await parallel([...ids], async (id) => {
        const row = existing.get(id);
        try {
            const current = await inspect(
                pool,
                id,
                items,
                Boolean(
                    row?.providerDeletedAt ||
                    row?.missingSince ||
                    (row?.upstreamUuid && !items.get(id)?.uuid),
                ),
            );
            if (!row) {
                if (!current) return;
                if (!dry) {
                    // Never overwrite another cluster's globally unique legacy ID.
                    await Server.create({
                        providerType: pool,
                        providerServerId: id,
                        name: current.name,
                        ip: current.ip || undefined,
                        ipLower: current.ip?.toLowerCase(),
                        status: current.status || "UNKNOWN",
                        ownerId: null,
                        lastSeenAt: now,
                        lastSyncedAt: now,
                        statusCheckedAt: now,
                        upstreamUuid: current.uuid,
                        upstreamHost: current.host,
                    });
                }
                results.added++;
            } else {
                const state = await apply(row, current, now, actor, "sync", dry);
                if (state === "archive" && !row.archiveConfirmedAt) results.missing++;
                if (state !== "waiting" && state !== "changed") results.updated++;
            }
        } catch {
            results.errors.push(pool + " / " + id + ": check inconclusive or update failed");
        }
    });
    results.plan.push(...Array.from(items.keys(), (id) => pool + "/" + id));
    return { mapped: rows.length, upstream: items.size };
}

export async function reviewRemoved(ids: string[], action: Exclude<Action, "sync">, actor: ActorRef) {
    return withSyncLock(async () => {
        const rows = await Server.find({ _id: { $in: ids }, providerDeletedAt: { $ne: null } });
        const outcomes: Record<string, string> = {};
        for (const pool of Object.keys(pools) as Pool[]) {
            const subset = rows.filter((row) => pools[pool].includes(row.providerType));
            if (!subset.length) continue;
            const items = await catalog(pool).catch(() => null);
            await parallel(subset, async (row) => {
                const id = String(row._id);
                outcomes[id] = "unavailable";
                if (!items) return;
                try {
                    const current = await inspect(pool, row.providerServerId, items, true);
                    outcomes[id] = await apply(row, current, new Date(), actor, action);
                } catch {
                    outcomes[id] = "unavailable";
                }
            });
        }
        return ids.map((id) => ({ id, result: outcomes[id] || "not_found" }));
    });
}
