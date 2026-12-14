import { connectDB, Server } from "@/lib/db";
import { countryNameFromCode, lookupIpLocation } from "@/lib/geoip";
import {
    extractProviderLocation,
    ServerLocation,
} from "@/lib/clientserver";

/**
 * Server-only location resolution and persistence.
 *
 * Order of truth:
 *   1. what the provider reports for the node
 *   2. what is stored on the Server record (set by an earlier sync/lookup)
 *   3. IP geolocation (only when the first two are empty)
 *
 * Resolved values are written back to the Server document so lists and future
 * requests never need to call the geolocation service again.
 */

const KNOWN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const UNKNOWN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

function clean(value: unknown): string | null {
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
}

/** Backfill the display name when a provider only returned an ISO code. */
function withCountryName(location: ServerLocation): ServerLocation {
    if (location.country) return location;
    const name = countryNameFromCode(location.countryCode);
    return name ? { ...location, country: name } : location;
}

export function locationFromRecord(doc: Record<string, any> | null | undefined): ServerLocation | null {
    if (!doc) return null;
    const city = clean(doc.city);
    const country = clean(doc.country);
    const countryCode = clean(doc.countryCode)?.toUpperCase() ?? null;
    const region = clean(doc.region);
    if (!city && !country && !countryCode) return null;
    return {
        city,
        country: country ?? countryNameFromCode(countryCode),
        countryCode,
        region,
        source: clean(doc.locationSource) || "database",
    };
}

function primaryIp(doc: Record<string, any> | null | undefined, raw?: Record<string, any> | null): string | null {
    return (
        clean(doc?.ip) ||
        clean(raw?.ip) ||
        clean(raw?.network?.primary?.ipv4?.[0]?.address) ||
        null
    );
}

function needsRefresh(doc: Record<string, any>): boolean {
    if (!doc.locationCheckedAt) return false; // manual/legacy data is authoritative
    const checkedAt = new Date(doc.locationCheckedAt).getTime();
    if (Number.isNaN(checkedAt)) return true;
    const source = clean(doc.locationSource) || "";
    const ttl = source === "unknown" ? UNKNOWN_TTL_MS : KNOWN_TTL_MS;
    return Date.now() - checkedAt > ttl;
}

/** Provider + stored location only. Safe to call from list/dashboard paths. */
export function resolveLocationSync(
    doc: Record<string, any> | null | undefined,
    raw?: Record<string, any> | null
): ServerLocation | null {
    const provider = extractProviderLocation(raw);
    if (provider) return withCountryName(provider);

    const stored = locationFromRecord(doc);
    if (stored) return stored;

    return null;
}

/**
 * Full resolution including an IP lookup. `forceLookup` bypasses the stored
 * record freshness check (used by the backfill script).
 */
export async function resolveServerLocation(
    doc: Record<string, any> | null | undefined,
    raw?: Record<string, any> | null,
    options: { allowLookup?: boolean; forceLookup?: boolean } = {}
): Promise<ServerLocation | null> {
    const provider = extractProviderLocation(raw);
    if (provider) return withCountryName(provider);

    const stored = locationFromRecord(doc);
    if (stored && !options.forceLookup && !needsRefresh(doc || {})) {
        return stored;
    }

    if (options.allowLookup === false) return stored;

    const ip = primaryIp(doc, raw);
    if (!ip) return stored;

    const geo = await lookupIpLocation(ip);
    if (geo) return withCountryName(geo);

    return stored;
}

/** Write a resolved location (or an explicit miss) onto the Server document. */
export async function persistServerLocation(
    serverId: string,
    location: ServerLocation | null,
    ip?: string | null
): Promise<void> {
    if (!serverId) return;

    const $set: Record<string, any> = {
        city: location?.city ?? null,
        country: location?.country ?? null,
        countryCode: location?.countryCode ?? null,
        region: location?.region ?? null,
        locationSource: location?.source ?? "unknown",
        locationCheckedAt: new Date(),
        locationIp: ip ?? null,
    };

    try {
        await Server.updateOne({ _id: serverId }, { $set });
    } catch (e) {
        console.error("persistServerLocation error:", e);
    }
}

/**
 * Resolve and store the location for a single server. Used by the server
 * detail pages so opening a server always corrects a missing/stale location.
 */
export async function resolveAndPersistServerLocation(
    doc: Record<string, any> | null | undefined,
    raw?: Record<string, any> | null,
    options: { allowLookup?: boolean; forceLookup?: boolean } = {}
): Promise<ServerLocation | null> {
    if (!doc?._id) return resolveServerLocation(doc, raw, options);

    const ip = primaryIp(doc, raw);
    const location = await resolveServerLocation(doc, raw, options);

    const storedSource = clean(doc.locationSource);
    const storedMatches =
        storedSource &&
        storedSource === (location?.source ?? "unknown") &&
        (doc.city ?? null) === (location?.city ?? null) &&
        (doc.country ?? null) === (location?.country ?? null) &&
        (doc.countryCode ?? null) === (location?.countryCode ?? null) &&
        (doc.locationIp ?? null) === ip;

    // Provider data is cheap to keep in sync; a database-sourced value only
    // needs writing when the IP changed or the record is stale.
    const shouldWrite =
        !storedMatches ||
        !doc.locationCheckedAt ||
        needsRefresh(doc) ||
        (doc.locationIp ?? null) !== ip;

    if (shouldWrite) {
        await persistServerLocation(String(doc._id), location, ip);
    }

    return location;
}

async function runWithConcurrency<T>(
    items: T[],
    limit: number,
    worker: (item: T) => Promise<void>
): Promise<void> {
    let cursor = 0;
    const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
        while (cursor < items.length) {
            const index = cursor++;
            await worker(items[index]);
        }
    });
    await Promise.all(workers);
}

export interface BackfillResult {
    scanned: number;
    updated: number;
    unresolved: number;
    errors: string[];
}

/**
 * Fill in missing/stale locations for every server that has an IP.
 * Intended to run once after deployment and then occasionally (cron/CLI).
 */
export async function backfillServerLocations(options?: {
    limit?: number;
    concurrency?: number;
    force?: boolean;
}): Promise<BackfillResult> {
    await connectDB();

    const docs = await Server.find({
        providerDeletedAt: null,
        ip: { $nin: [null, ""] },
    })
        .select("_id name ip city country countryCode region locationSource locationCheckedAt locationIp")
        .limit(options?.limit && options.limit > 0 ? options.limit : 0)
        .lean();

    const result: BackfillResult = { scanned: docs.length, updated: 0, unresolved: 0, errors: [] };
    const concurrency = options?.concurrency ?? 4;

    await runWithConcurrency(docs, concurrency, async (doc: any) => {
        try {
            if (!options?.force && locationFromRecord(doc) && !needsRefresh(doc)) {
                return;
            }

            const location = await resolveServerLocation(doc, null, {
                allowLookup: true,
                forceLookup: !!options?.force,
            });

            await persistServerLocation(String(doc._id), location, doc.ip);
            if (location && location.source !== "unknown") result.updated += 1;
            else result.unresolved += 1;
        } catch (e) {
            result.errors.push(`${doc.name || doc._id}: ${(e as Error).message}`);
        }
    });

    return result;
}
