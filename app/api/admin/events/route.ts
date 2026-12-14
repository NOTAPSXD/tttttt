import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { AuditLog, connectDB, LoginHistory, SyncRun } from "@/lib/db";
import { isAdmin } from "@/lib/permissions";

export type UnifiedEventType = "audit" | "login" | "sync";

export interface UnifiedEvent {
    id: string;
    type: UnifiedEventType;
    action: string;
    actor: string | null;
    target: string | null;
    status: string;
    details: unknown;
    at: string;
}

export async function GET(req: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session || !isAdmin(String(session.user.role))) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const sp = req.nextUrl.searchParams;
    const typeFilter = (sp.get("type") || "all").toLowerCase();
    const page = Math.max(1, parseInt(sp.get("page") || "1", 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(sp.get("limit") || "25", 10) || 25));
    const fetchLimit = page * limit;

    await connectDB();

    const wantAudit = typeFilter === "all" || typeFilter === "audit";
    const wantLogin = typeFilter === "all" || typeFilter === "login";
    const wantSync = typeFilter === "all" || typeFilter === "sync";

    const [auditRows, loginRows, syncRows, auditTotal, loginTotal, syncTotal] = await Promise.all([
        wantAudit
            ? AuditLog.find({})
                  .select("action actorEmail actorRole targetType targetName ip ts")
                  .sort({ ts: -1 })
                  .limit(fetchLimit)
                  .lean()
            : Promise.resolve([]),
        wantLogin
            ? LoginHistory.find({})
                  .populate("userId", "email name")
                  .select("userId ip status reason at")
                  .sort({ at: -1 })
                  .limit(fetchLimit)
                  .lean()
            : Promise.resolve([]),
        wantSync
            ? SyncRun.find({})
                  .select("status added updated missing startedAt finishedAt errorsList")
                  .sort({ startedAt: -1 })
                  .limit(fetchLimit)
                  .lean()
            : Promise.resolve([]),
        wantAudit ? AuditLog.countDocuments({}) : Promise.resolve(0),
        wantLogin ? LoginHistory.countDocuments({}) : Promise.resolve(0),
        wantSync ? SyncRun.countDocuments({}) : Promise.resolve(0),
    ]);

    const events: UnifiedEvent[] = [];

    for (const a of auditRows as any[]) {
        events.push({
            id: `audit:${a._id}`,
            type: "audit",
            action: a.action,
            actor: a.actorEmail || a.actorRole || null,
            target: a.targetName || a.targetType || null,
            status: "ok",
            details: { ip: a.ip || null, targetType: a.targetType || null },
            at: new Date(a.ts).toISOString(),
        });
    }

    for (const l of loginRows as any[]) {
        events.push({
            id: `login:${l._id}`,
            type: "login",
            action: l.status === "success" ? "LOGIN_SUCCESS" : "LOGIN_FAILED",
            actor: l.userId?.email || l.userId?.name || null,
            target: l.ip || null,
            status: l.status,
            details: { reason: l.reason || null, ip: l.ip || null },
            at: new Date(l.at).toISOString(),
        });
    }

    for (const s of syncRows as any[]) {
        events.push({
            id: `sync:${s._id}`,
            type: "sync",
            action: "PROVIDER_SYNC",
            actor: "system",
            target: `+${s.added || 0} / ~${s.updated || 0} / -${s.missing || 0}`,
            status: s.status,
            details: { added: s.added, updated: s.updated, missing: s.missing, errors: s.errorsList?.length || 0 },
            at: new Date(s.startedAt).toISOString(),
        });
    }

    events.sort((a, b) => b.at.localeCompare(a.at));

    const total = auditTotal + loginTotal + syncTotal;
    const start = (page - 1) * limit;
    const paged = events.slice(start, start + limit);

    return NextResponse.json({
        events: paged,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.max(1, Math.ceil(total / limit)),
        },
    });
}
