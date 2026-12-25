import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { canAccessServerId, hasScope, verifyApiKey } from "@/lib/api-keys";
import { Server, connectDB } from "@/lib/db";
import { getAdapterForServer } from "@/lib/providers";
import { providerErrorToResponse } from "@/lib/audit";
import { rateLimit } from "@/lib/rate-limit";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const auth = await verifyApiKey(req);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    if (!hasScope(auth.ctx.key.scopes || [], "servers:stats") && !hasScope(auth.ctx.key.scopes || [], "servers:read")) {
        return NextResponse.json({ error: "Missing required scope: servers:stats" }, { status: 403 });
    }

    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) {
        return NextResponse.json({ error: "Invalid server ID." }, { status: 400 });
    }
    if (!canAccessServerId(auth.ctx.key, id)) {
        return NextResponse.json({ error: "This API key cannot access that server." }, { status: 403 });
    }

    const rl = await rateLimit(`v1_stats:${String(auth.ctx.key._id)}`, 30, 60_000);
    if (!rl.success) return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });

    await connectDB();
    const server = await Server.findOne({ _id: id, ownerId: auth.ctx.user.id, providerDeletedAt: null });
    if (!server) return NextResponse.json({ error: "Server not found." }, { status: 404 });

    try {
        const adapter = getAdapterForServer(server);
        const state = await adapter.getState(server.providerServerId);
        return NextResponse.json({
            id: String(server._id),
            name: server.name,
            status: server.suspended ? "SUSPENDED" : server.status,
            state: state ?? null,
        });
    } catch (e) {
        const mapped = providerErrorToResponse(e);
        return NextResponse.json({ error: mapped.message }, { status: mapped.status });
    }
}
