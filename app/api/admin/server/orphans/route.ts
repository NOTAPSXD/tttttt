import { Server, SyncRun } from "@/lib/db";
import { adminAccess } from "@/lib/admin-access";
import { reviewRemoved } from "@/lib/reconcile";
import { normalizeProviderType } from "@/lib/providers";
import { rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";
const forbidden = () => Response.json({ error: "Administrator sign-in required." }, { status: 403 });

export async function GET(req: Request) {
    const actor = await adminAccess(req);
    if (!actor || actor.machine) return forbidden();
    const [records, last] = await Promise.all([
        Server.find({ $or: [{ providerDeletedAt: { $ne: null } }, { missingSince: { $ne: null } }] })
            .sort({ providerDeletedAt: -1, missingSince: -1 })
            .populate("ownerId", "name email")
            .lean(),
        SyncRun.findOne().sort({ startedAt: -1 }).select("finishedAt errorsList").lean(),
    ]);
    const orphans = records.map((s) => ({
        id: String(s._id),
        provider: normalizeProviderType(s.providerType),
        ref: s.providerServerId,
        name: s.name,
        ip: s.ip || null,
        owner: s.ownerId?.email || s.ownerEmail || s.ownerName || null,
        lastSeen: s.lastSeenAt || null,
        missingSince: s.missingSince || s.providerDeletedAt,
        archived: s.providerDeletedAt || null,
        checks: s.missingChecks || 0,
        review: Boolean(s.identityReview),
        confirmed: s.archiveConfirmedAt || null,
    }));
    return Response.json(
        { orphans, lastRun: last?.finishedAt || null, issues: last?.errorsList?.length || 0 },
        { headers: { "Cache-Control": "private, no-store" } },
    );
}
async function change(req: Request) {
    const actor = await adminAccess(req);
    if (!actor || actor.machine) return forbidden();
    const body = await req.json().catch(() => null);
    const { action, ids } = body || {};
    if (
        !Array.isArray(ids) ||
        !ids.length ||
        ids.length > 50 ||
        new Set(ids).size !== ids.length ||
        !ids.every((id) => typeof id === "string" && /^[a-f0-9]{24}$/.test(id)) ||
        (req.method === "DELETE"
            ? action !== "delete" || body.confirm !== "DELETE"
            : !["recheck", "restore"].includes(action))
    ) {
        return Response.json(
            { error: "Invalid action or selection. Select up to 50 records." },
            { status: 400 },
        );
    }
    if (!(await rateLimit("archive_" + actor.user.id, 20, 60000)).success)
        return Response.json({ error: "Please wait before retrying." }, { status: 429 });
    const results = await reviewRemoved(ids, action, actor.user);
    if (!results) return Response.json({ error: "Sync in progress. Try again shortly." }, { status: 409 });
    return Response.json({ results });
}
export { change as POST, change as DELETE };
