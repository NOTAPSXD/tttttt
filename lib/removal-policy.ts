export const SYNC_INTERVAL = 10 * 60 * 1000;
export const RETENTION = 30 * 24 * 60 * 60 * 1000;
export const activeServer = {
    providerDeletedAt: null,
    missingSince: null,
    identityReview: { $ne: true },
} as const;

export type Evidence = {
    uuid: string | null;
    host: string | null;
    ip: string | null;
    name: string;
    status: string | null;
};
export type History = {
    providerDeletedAt?: Date | null;
    archiveConfirmedAt?: Date | null;
    missingSince?: Date | null;
    lastMissAt?: Date | null;
    missingChecks?: number;
    identityReview?: boolean;
    upstreamUuid?: string | null;
    upstreamHost?: string | null;
    ip?: string | null;
    hostname?: string | null;
    name?: string;
};

export function matchesIdentity(row: History, current: Evidence) {
    if (row.upstreamUuid) return row.upstreamUuid === current.uuid;
    const known = (row.upstreamHost || row.hostname || row.name)?.toLowerCase().trim();
    return Boolean(row.ip && known && row.ip === current.ip && known === current.host);
}

export function decision(row: History, current: Evidence | null, now: Date, manualRestore = false) {
    if (!current) {
        if (row.identityReview) return "waiting";
        if (row.lastMissAt && now.getTime() - row.lastMissAt.getTime() < SYNC_INTERVAL - 5000)
            return "waiting";
        if (
            row.providerDeletedAt &&
            row.archiveConfirmedAt &&
            !row.identityReview &&
            now.getTime() - row.archiveConfirmedAt.getTime() >= RETENTION
        )
            return "purge";
        return (row.missingChecks || 0) >= 2 ? "archive" : "verify";
    }
    if (row.upstreamUuid && row.upstreamUuid !== current.uuid) return "review";
    if (row.providerDeletedAt || row.identityReview) {
        if (!matchesIdentity(row, current)) return "review";
        return manualRestore || row.upstreamUuid ? "restore" : "review";
    }
    if (row.missingSince && !matchesIdentity(row, current)) return "review";
    return "present";
}
