import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import mongoose from "mongoose";
import { authOptions } from "@/lib/auth";
import { ApiKey, User, connectDB } from "@/lib/db";
import { isAdmin } from "@/lib/permissions";
import {
    ADMIN_API_SCOPES,
    USER_API_SCOPES,
    generateApiKey,
    sanitizeIps,
    sanitizeObjectIds,
    sanitizeScopes,
    serializeApiKey,
} from "@/lib/api-keys";
import { logAudit } from "@/lib/audit";

async function requireAdminSession() {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id || !isAdmin(String(session.user.role))) return null;
    return session;
}

export async function GET() {
    const session = await requireAdminSession();
    if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    await connectDB();
    const keys = await ApiKey.find({}).sort({ createdAt: -1 }).limit(200).lean();
    const userIds = Array.from(new Set(keys.map((k) => String(k.userId))));
    const users = await User.find({ _id: { $in: userIds } }).select("name email role").lean();
    const userMap = new Map(users.map((u) => [String(u._id), u]));

    const enriched = keys.map((k) => {
        const owner = userMap.get(String(k.userId));
        return {
            ...serializeApiKey(k as any),
            ownerName: owner?.name || "Unknown",
            ownerEmail: owner?.email || null,
            ownerRole: owner?.role || null,
        };
    });

    return NextResponse.json({
        keys: enriched,
        adminScopes: [...ADMIN_API_SCOPES],
        userScopes: [...USER_API_SCOPES],
        stats: {
            total: enriched.length,
            active: enriched.filter((k) => k.active).length,
            adminActive: enriched.filter((k) => k.active && k.kind === "admin").length,
            userActive: enriched.filter((k) => k.active && k.kind === "user").length,
            revoked: enriched.filter((k) => k.revokedAt).length,
        },
    });
}

export async function POST(req: Request) {
    const session = await requireAdminSession();
    if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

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

    const kind = body.kind === "user" ? "user" : "admin";
    const targetUserId = body.userId && mongoose.isValidObjectId(String(body.userId))
        ? String(body.userId)
        : session.user.id;

    await connectDB();
    const targetUser = await User.findById(targetUserId).select("role suspended status email").lean();
    if (!targetUser || targetUser.suspended || targetUser.status === "suspended") {
        return NextResponse.json({ error: "Target account not found or suspended." }, { status: 400 });
    }
    if (kind === "admin" && !isAdmin(targetUser.role)) {
        return NextResponse.json({ error: "Admin API keys must belong to an ADMIN or SUPER_ADMIN user." }, { status: 400 });
    }

    const scopes = sanitizeScopes(body.scopes, kind);
    const allowedIps = sanitizeIps(body.allowedIps);
    const allowedServerIds = sanitizeObjectIds(body.allowedServerIds);

    let expiresAt: Date | null = null;
    if (body.expiresInDays != null && body.expiresInDays !== "" && body.expiresInDays !== "never") {
        const days = Number(body.expiresInDays);
        if (!Number.isFinite(days) || days < 1 || days > 365) {
            return NextResponse.json({ error: "Expiry must be between 1 and 365 days." }, { status: 400 });
        }
        expiresAt = new Date(Date.now() + days * 86_400_000);
    }

    const { raw, prefix, hash } = generateApiKey(kind);
    const created = await ApiKey.create({
        userId: targetUserId,
        name,
        prefix,
        keyHash: hash,
        kind,
        scopes,
        allowedServerIds,
        allowedIps,
        expiresAt,
    });

    await logAudit(
        { id: session.user.id, role: String(session.user.role), email: session.user.email ?? undefined },
        "ADMIN_API_KEY_CREATED",
        { id: String(created._id), type: "api_key", name },
        undefined,
        { prefix, kind, targetUserId, scopes, allowedIps, expiresAt },
        { ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || undefined }
    );

    return NextResponse.json(
        {
            apiKey: serializeApiKey(created as any),
            secret: raw,
            warning: "Copy this key now. It cannot be shown again.",
        },
        { status: 201 }
    );
}
