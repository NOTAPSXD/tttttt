import { activeServer } from "@/lib/removal-policy";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { connectDB, Server } from "@/lib/db";
import { getAdapterForServer } from "@/lib/providers";
import { isAdmin } from "@/lib/permissions";
import { logAudit, notifyUser, providerErrorToResponse } from "@/lib/audit";
import { rateLimit } from "@/lib/rate-limit";
import { invalidateClientCache } from "@/lib/client-data";
import { parseBody, z } from "@/lib/validation";

const rebuildSchema = z.object({
    osId: z.string().trim().min(1, { error: "OS template id is required" }),
    hostname: z.string().trim().max(100).optional(),
    password: z.string().min(8).max(72).optional(),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const rl = await rateLimit(`rebuild:${session.user.id}`, 3, 60_000);
    if (!rl.success) {
        return NextResponse.json({ error: "Too many rebuild requests. Please wait." }, { status: 429 });
    }

    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) {
        return NextResponse.json({ error: "Server not found" }, { status: 404 });
    }

    const parsed = await parseBody(req, rebuildSchema);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

    await connectDB();
    const admin = isAdmin(String(session.user.role));
    const query = admin ? { _id: id } : { _id: id, ownerId: session.user.id };
    const server = await Server.findOne({...query,...activeServer}).select("_id name ownerId providerServerId providerType suspended").lean();
    if (!server) return NextResponse.json({ error: "Server not found" }, { status: 404 });

    if (server.suspended && !admin) {
        return NextResponse.json({ error: "This server is suspended." }, { status: 403 });
    }

    const adapter = getAdapterForServer(server);
    const caps = await adapter.probeCapabilities().catch(() => null);
    if (!caps || !caps.rebuild) {
        return NextResponse.json({ error: "OS rebuild is not supported for this server's infrastructure." }, { status: 400 });
    }

    try {
        const result = await adapter.rebuild(server.providerServerId, {
            osId: parsed.data.osId,
            hostname: parsed.data.hostname,
            password: parsed.data.password,
        });

        if (!result.success) {
            return NextResponse.json({ error: result.error?.message || "Provider rejected rebuild." }, { status: 500 });
        }

        invalidateClientCache(String(server.ownerId || ""), id);
        await logAudit(
            { id: session.user.id, role: String(session.user.role), email: session.user.email ?? undefined },
            "SERVER_REBUILD",
            { id, type: "server", name: server.name },
            undefined,
            { osId: parsed.data.osId, hostname: parsed.data.hostname }
        );
        if (server.ownerId) {
            await notifyUser(String(server.ownerId), "Server rebuild initiated", `OS reinstall started for "${server.name}".`).catch(() => {});
        }

        return NextResponse.json(result.data ?? { ok: true });
    } catch (e) {
        const mapped = providerErrorToResponse(e);
        return NextResponse.json({ error: mapped.message }, { status: mapped.status });
    }
}
