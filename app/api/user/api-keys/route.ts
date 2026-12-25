import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import mongoose from "mongoose";
import { authOptions } from "@/lib/auth";
import { ApiKey, Server, connectDB } from "@/lib/db";
import {
    generateApiKey,
    sanitizeIps,
    sanitizeObjectIds,
    sanitizeScopes,
    serializeApiKey,
    USER_API_SCOPES,
} from "@/lib/api-keys";
import { logAudit } from "@/lib/audit";
import { rateLimit } from "@/lib/rate-limit";

const MAX_USER_KEYS = 10;

export async function GET() {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await connectDB();
    const [keys, servers] = await Promise.all([
        ApiKey.find({ userId: session.user.id, kind: "user" }).sort({ createdAt: -1 }).lean(),
        Server.find({ ownerId: session.user.id, providerDeletedAt: null })
            .select("name hostname ip status")
            .sort({ name: 1 })
            .lean(),
    ]);

    return NextResponse.json({
        keys: keys.map((k) => serializeApiKey(k as any)),
        availableScopes: [...USER_API_SCOPES],
        servers: servers.map((s) => ({
            id: String(s._id),
            name: s.name,
            hostname: s.hostname || null,
            ip: s.ip || null,
            status: s.status,
        })),
    });
}

export async function POST(req: Request) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const rl = await rateLimit(`apikey_create:${session.user.id}`, 10, 60_000);
    if (!rl.success) {
        return NextResponse.json({ error: "Too many key creation requests. Wait a minute." }, { status: 429 });
    }

    let body: Record<string, unknown> = {};
    try {
        body = await req.json();
    } catch {
        return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }

    const name = String(body.name || "").trim();
    if (name.length < 2 || name.length > 80) {
        return NextResponse.json({ error: "Key name must be between 2 and 80 characters." }, { status: 400 });
    }

    await connectDB();
    const activeCount = await ApiKey.countDocuments({
        userId: session.user.id,
        kind: "user",
        revokedAt: null,
    });
    if (activeCount >= MAX_USER_KEYS) {
        return NextResponse.json({ error: `You can have at most ${MAX_USER_KEYS} active API keys.` }, { status: 400 });
    }

    const scopes = sanitizeScopes(body.scopes, "user");
    const allowedIps = sanitizeIps(body.allowedIps);

    // Ensure requested server restrictions belong strictly to this user
    const requestedServerIds = sanitizeObjectIds(body.allowedServerIds);
    let allowedServerIds: mongoose.Types.ObjectId[] = [];
    if (requestedServerIds.length > 0) {
        const owned = await Server.find({
            _id: { $in: requestedServerIds },
            ownerId: session.user.id,
        }).select("_id").lean();
        allowedServerIds = owned.map((s) => s._id as mongoose.Types.ObjectId);
    }

    let expiresAt: Date | null = null;
    if (body.expiresInDays != null && body.expiresInDays !== "" && body.expiresInDays !== "never") {
        const days = Number(body.expiresInDays);
        if (!Number.isFinite(days) || days < 1 || days > 365) {
            return NextResponse.json({ error: "Expiry must be between 1 and 365 days." }, { status: 400 });
        }
        expiresAt = new Date(Date.now() + days * 86_400_000);
    }

    const { raw, prefix, hash } = generateApiKey("user");
    const created = await ApiKey.create({
        userId: session.user.id,
        name,
        prefix,
        keyHash: hash,
        kind: "user",
        scopes,
        allowedServerIds,
        allowedIps,
        expiresAt,
    });

    await logAudit(
        { id: session.user.id, role: String(session.user.role), email: session.user.email ?? undefined },
        "API_KEY_CREATED",
        { id: String(created._id), type: "api_key", name },
        undefined,
        { prefix, kind: "user", scopes, allowedServerIds: allowedServerIds.map(String), allowedIps, expiresAt },
        { ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || undefined }
    );

    return NextResponse.json(
        {
            apiKey: serializeApiKey(created as any),
            secret: raw,
            warning: "Copy this key now. You will not be able to view it again.",
        },
        { status: 201 }
    );
}
