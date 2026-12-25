import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { canAccessServerId, verifyApiKey } from "@/lib/api-keys";
import { Server, connectDB } from "@/lib/db";
import { getCapabilities } from "@/lib/providers";
import { rateLimit } from "@/lib/rate-limit";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const auth = await verifyApiKey(req, { requiredScope: "servers:read" });
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) {
        return NextResponse.json({ error: "Invalid server ID." }, { status: 400 });
    }
    if (!canAccessServerId(auth.ctx.key, id)) {
        return NextResponse.json({ error: "This API key cannot access that server." }, { status: 403 });
    }

    const rl = await rateLimit(`v1_get:${String(auth.ctx.key._id)}`, 60, 60_000);
    if (!rl.success) return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });

    await connectDB();
    const server = await Server.findOne({ _id: id, ownerId: auth.ctx.user.id, providerDeletedAt: null })
        .select("name hostname status suspended ip cpu ram disk city country countryCode region planLabel providerType renewalDate expiresAt createdAt updatedAt")
        .lean();

    if (!server) return NextResponse.json({ error: "Server not found." }, { status: 404 });

    const caps = await getCapabilities(server.providerType).catch(() => null);

    return NextResponse.json({
        server: {
            id: String(server._id),
            name: server.name,
            hostname: server.hostname || null,
            status: server.suspended ? "SUSPENDED" : server.status,
            suspended: Boolean(server.suspended),
            ip: server.ip || null,
            specs: {
                cpu: server.cpu || null,
                ram: server.ram || null,
                disk: server.disk || null,
            },
            location: {
                city: server.city || null,
                country: server.country || null,
                countryCode: server.countryCode || null,
                region: server.region || null,
            },
            plan: server.planLabel || null,
            capabilities: caps
                ? {
                      power: Boolean(caps.power),
                      vnc: Boolean(caps.vnc),
                      resetPassword: Boolean(caps.resetPassword),
                      rebuild: Boolean(caps.rebuild),
                  }
                : null,
            renewalDate: server.renewalDate || server.expiresAt || null,
            createdAt: server.createdAt,
            updatedAt: server.updatedAt,
        },
    });
}
