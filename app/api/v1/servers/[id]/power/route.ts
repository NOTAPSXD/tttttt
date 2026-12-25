import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { canAccessServerId, verifyApiKey } from "@/lib/api-keys";
import { Server, connectDB } from "@/lib/db";
import { getAdapterForServer, getCapabilities } from "@/lib/providers";
import { activeServer } from "@/lib/removal-policy";
import { logAudit, notifyUser, providerErrorToResponse } from "@/lib/audit";
import { rateLimit } from "@/lib/rate-limit";
import { parseBody, powerActionSchema } from "@/lib/validation";
import { invalidateClientCache } from "@/lib/client-data";

const VALID_ACTIONS = ["boot", "shutdown", "powerOff", "restart"] as const;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const auth = await verifyApiKey(req, { requiredScope: "servers:power" });
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) {
        return NextResponse.json({ error: "Invalid server ID." }, { status: 400 });
    }
    if (!canAccessServerId(auth.ctx.key, id)) {
        return NextResponse.json({ error: "This API key cannot access that server." }, { status: 403 });
    }

    const rl = await rateLimit(`v1_power:${String(auth.ctx.key._id)}`, 10, 60_000);
    if (!rl.success) {
        return NextResponse.json(
            { error: "Too many power actions. Please wait before retrying." },
            { status: 429, headers: { "Retry-After": String(Math.max(1, Math.ceil(((rl.resetAt?.getTime() || 0) - Date.now()) / 1000))) } }
        );
    }

    const parsed = await parseBody(req, powerActionSchema);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const { action } = parsed.data;
    if (!VALID_ACTIONS.includes(action)) {
        return NextResponse.json({ error: "Invalid action. Use boot, shutdown, powerOff, or restart." }, { status: 400 });
    }

    await connectDB();
    const server = await Server.findOne({ _id: id, ownerId: auth.ctx.user.id, ...activeServer });
    if (!server) return NextResponse.json({ error: "Server not found." }, { status: 404 });

    if (server.suspended) {
        return NextResponse.json({ error: "This server is suspended. Contact support to restore service." }, { status: 403 });
    }

    const caps = await getCapabilities(server.providerType).catch(() => null);
    if (caps && !caps.power) {
        return NextResponse.json({ error: "Power actions are not available for this server." }, { status: 400 });
    }

    try {
        const adapter = getAdapterForServer(server);
        const result = await adapter.power(server.providerServerId, action);
        if (!result.success) {
            return NextResponse.json({ error: result.error?.message || "Provider rejected this action." }, { status: 500 });
        }

        invalidateClientCache(auth.ctx.user.id, id);
        await logAudit(
            { id: auth.ctx.user.id, role: auth.ctx.user.role, email: auth.ctx.user.email },
            `API_SERVER_${action.toUpperCase()}`,
            { id, type: "server", name: server.name },
            undefined,
            { action, apiKeyPrefix: auth.ctx.key.prefix },
            { ip: auth.ctx.ip || undefined }
        );
        await notifyUser(
            auth.ctx.user.id,
            "API power action",
            `"${server.name}" received "${action}" via API key ${auth.ctx.key.prefix}…`
        ).catch(() => {});

        return NextResponse.json({ success: true, serverId: id, action });
    } catch (e) {
        const mapped = providerErrorToResponse(e);
        return NextResponse.json({ error: mapped.message }, { status: mapped.status });
    }
}
