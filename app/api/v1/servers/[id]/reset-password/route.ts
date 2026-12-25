import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { canAccessServerId, verifyApiKey } from "@/lib/api-keys";
import { Server, connectDB } from "@/lib/db";
import { getAdapterForServer, getCapabilities } from "@/lib/providers";
import { activeServer } from "@/lib/removal-policy";
import { logAudit, providerErrorToResponse } from "@/lib/audit";
import { rateLimit } from "@/lib/rate-limit";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const auth = await verifyApiKey(req, { requiredScope: "servers:password" });
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) {
        return NextResponse.json({ error: "Invalid server ID." }, { status: 400 });
    }
    if (!canAccessServerId(auth.ctx.key, id)) {
        return NextResponse.json({ error: "This API key cannot access that server." }, { status: 403 });
    }

    const rl = await rateLimit(`v1_pw:${String(auth.ctx.key._id)}`, 3, 60_000);
    if (!rl.success) return NextResponse.json({ error: "Too many password reset requests." }, { status: 429 });

    await connectDB();
    const server = await Server.findOne({ _id: id, ownerId: auth.ctx.user.id, ...activeServer });
    if (!server) return NextResponse.json({ error: "Server not found." }, { status: 404 });
    if (server.suspended) return NextResponse.json({ error: "Server is suspended." }, { status: 403 });

    const caps = await getCapabilities(server.providerType).catch(() => null);
    if (caps && !caps.resetPassword) {
        return NextResponse.json({ error: "Password reset is not supported on this server." }, { status: 400 });
    }

    try {
        const adapter = getAdapterForServer(server);
        if (!adapter.resetPassword) {
            return NextResponse.json({ error: "Password reset is not available." }, { status: 400 });
        }
        const res = await adapter.resetPassword(server.providerServerId);

        await logAudit(
            { id: auth.ctx.user.id, role: auth.ctx.user.role, email: auth.ctx.user.email },
            "API_SERVER_RESET_PASSWORD",
            { id, type: "server", name: server.name },
            undefined,
            { apiKeyPrefix: auth.ctx.key.prefix },
            { ip: auth.ctx.ip || undefined }
        );

        return NextResponse.json({
            success: true,
            serverId: id,
            password: res.expectedPassword ?? null,
        });
    } catch (e) {
        const mapped = providerErrorToResponse(e);
        return NextResponse.json({ error: mapped.message }, { status: mapped.status });
    }
}
