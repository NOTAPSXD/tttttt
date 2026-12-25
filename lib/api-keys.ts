import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import mongoose from 'mongoose';
import { ApiKey, User, connectDB, type ApiKeyKind, type IApiKey } from '@/lib/db';
import { isAdmin } from '@/lib/permissions';

export const USER_API_SCOPES = [
    'servers:read',
    'servers:stats',
    'servers:power',
    'servers:password',
    'servers:vnc',
    'servers:rebuild',
] as const;

export const ADMIN_API_SCOPES = [
    ...USER_API_SCOPES,
    'admin:inventory',
    'admin:users',
    'admin:assign',
    'admin:audit',
    'admin:*',
] as const;

export type ApiKeyScope = (typeof ADMIN_API_SCOPES)[number];

export const DEFAULT_USER_SCOPES: string[] = ['servers:read', 'servers:stats', 'servers:power'];
export const DEFAULT_ADMIN_SCOPES: string[] = ['admin:*'];

export function generateApiKey(kind: ApiKeyKind = 'user'): { raw: string; prefix: string; hash: string } {
    const tag = kind === 'admin' ? 'ch_admin_' : 'ch_live_';
    const secret = randomBytes(28).toString('base64url');
    const raw = `${tag}${secret}`;
    return {
        raw,
        prefix: raw.slice(0, tag.length + 8),
        hash: hashApiKey(raw),
    };
}

export function hashApiKey(raw: string): string {
    return createHash('sha256').update(raw, 'utf8').digest('hex');
}

export function extractBearerOrApiKey(req: Request): string | null {
    const auth = req.headers.get('authorization');
    if (auth && /^Bearer\s+/i.test(auth)) {
        const val = auth.replace(/^Bearer\s+/i, '').trim();
        if (val) return val;
    }
    const header = req.headers.get('x-api-key')?.trim();
    if (header) return header;
    return null;
}

export function hasScope(keyScopes: string[], required?: string): boolean {
    if (!required) return true;
    if (keyScopes.includes('*') || keyScopes.includes('admin:*')) return true;
    if (keyScopes.includes(required)) return true;
    const [ns] = required.split(':');
    if (ns && keyScopes.includes(`${ns}:*`)) return true;
    return false;
}

export function getClientIp(req: Request): string | null {
    const xff = req.headers.get('x-forwarded-for');
    if (xff) return xff.split(',')[0]?.trim() || null;
    const real = req.headers.get('x-real-ip')?.trim();
    return real || null;
}

export function isIpAllowed(ip: string | null, allowlist?: string[]): boolean {
    if (!allowlist || allowlist.length === 0) return true;
    if (!ip) return false;
    return allowlist.some((entry) => entry.trim() === ip.trim());
}

export interface VerifiedApiKey {
    key: IApiKey;
    user: {
        id: string;
        name: string;
        email: string;
        role: string;
    };
    ip: string | null;
}

export type VerifyKeyResult =
    | { ok: true; ctx: VerifiedApiKey }
    | { ok: false; status: number; error: string };

/**
 * Verifies a DB-backed API key (`ch_live_...` or `ch_admin_...`), checks revocation,
 * expiry, IP allowlist, scope, and owning user status. Never leaks internal details.
 */
export async function verifyApiKey(
    req: Request,
    options: { requiredScope?: string; requireAdmin?: boolean } = {}
): Promise<VerifyKeyResult> {
    const raw = extractBearerOrApiKey(req);
    if (!raw) {
        return { ok: false, status: 401, error: 'Missing API key. Pass Authorization: Bearer <key> or x-api-key.' };
    }
    if (!raw.startsWith('ch_live_') && !raw.startsWith('ch_admin_')) {
        return { ok: false, status: 401, error: 'Invalid API key format.' };
    }

    await connectDB();
    const keyHash = hashApiKey(raw);
    const keyDoc = await ApiKey.findOne({ keyHash }).lean<IApiKey | null>();
    if (!keyDoc) {
        return { ok: false, status: 401, error: 'Invalid API key.' };
    }

    // Constant-time confirmation against stored hash
    const a = Buffer.from(keyDoc.keyHash, 'hex');
    const b = Buffer.from(keyHash, 'hex');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
        return { ok: false, status: 401, error: 'Invalid API key.' };
    }

    if (keyDoc.revokedAt) {
        return { ok: false, status: 401, error: 'API key has been revoked.' };
    }
    if (keyDoc.expiresAt && new Date(keyDoc.expiresAt).getTime() <= Date.now()) {
        return { ok: false, status: 401, error: 'API key has expired.' };
    }

    const ip = getClientIp(req);
    if (!isIpAllowed(ip, keyDoc.allowedIps)) {
        return { ok: false, status: 403, error: 'IP address is not allowed for this API key.' };
    }

    if (options.requireAdmin && keyDoc.kind !== 'admin') {
        return { ok: false, status: 403, error: 'Admin API key required.' };
    }

    if (options.requiredScope && !hasScope(keyDoc.scopes || [], options.requiredScope)) {
        return { ok: false, status: 403, error: `Missing required scope: ${options.requiredScope}` };
    }

    const user = await User.findById(keyDoc.userId).select('name email role status suspended').lean();
    if (!user || user.suspended || user.status === 'suspended') {
        return { ok: false, status: 403, error: 'Owning account is inactive or suspended.' };
    }
    if (options.requireAdmin && !isAdmin(user.role)) {
        return { ok: false, status: 403, error: 'Owning account does not have admin privileges.' };
    }

    // Fire-and-forget usage tracking
    ApiKey.updateOne(
        { _id: keyDoc._id },
        { $set: { lastUsedAt: new Date(), lastUsedIp: ip || null }, $inc: { usageCount: 1 } }
    ).catch(() => {});

    return {
        ok: true,
        ctx: {
            key: keyDoc,
            user: {
                id: String(user._id),
                name: user.name,
                email: user.email,
                role: user.role,
            },
            ip,
        },
    };
}

export function canAccessServerId(key: Pick<IApiKey, 'allowedServerIds'>, serverId: string): boolean {
    if (!key.allowedServerIds || key.allowedServerIds.length === 0) return true;
    return key.allowedServerIds.some((id: unknown) => String(id) === String(serverId));
}

export function serializeApiKey(doc: IApiKey) {
    return {
        id: String(doc._id),
        userId: String(doc.userId),
        name: doc.name,
        prefix: doc.prefix,
        kind: doc.kind,
        scopes: doc.scopes || [],
        allowedServerIds: (doc.allowedServerIds || []).map(String),
        allowedIps: doc.allowedIps || [],
        usageCount: doc.usageCount || 0,
        lastUsedAt: doc.lastUsedAt || null,
        lastUsedIp: doc.lastUsedIp || null,
        expiresAt: doc.expiresAt || null,
        revokedAt: doc.revokedAt || null,
        createdAt: doc.createdAt || null,
        active: !doc.revokedAt && (!doc.expiresAt || new Date(doc.expiresAt).getTime() > Date.now()),
    };
}

export function sanitizeScopes(input: unknown, kind: ApiKeyKind): string[] {
    const allowed = new Set<string>(kind === 'admin' ? ADMIN_API_SCOPES : USER_API_SCOPES);
    if (!Array.isArray(input) || input.length === 0) {
        return kind === 'admin' ? [...DEFAULT_ADMIN_SCOPES] : [...DEFAULT_USER_SCOPES];
    }
    const clean = Array.from(
        new Set(input.map((s) => String(s).trim()).filter((s) => allowed.has(s)))
    );
    return clean.length > 0 ? clean : (kind === 'admin' ? [...DEFAULT_ADMIN_SCOPES] : [...DEFAULT_USER_SCOPES]);
}

export function sanitizeObjectIds(input: unknown): string[] {
    if (!Array.isArray(input)) return [];
    return Array.from(
        new Set(input.map((v) => String(v).trim()).filter((v) => mongoose.isValidObjectId(v)))
    );
}

export function sanitizeIps(input: unknown): string[] {
    if (!input) return [];
    const arr = Array.isArray(input)
        ? input
        : String(input).split(/[,\s]+/);
    return Array.from(
        new Set(arr.map((v) => String(v).trim()).filter((v) => v.length >= 3 && v.length <= 64))
    ).slice(0, 20);
}
