import { NextResponse } from "next/server";
import { verifyApiKey } from "@/lib/api-keys";
import { Server, connectDB } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";

export async function GET(req: Request) {
    const auth = await verifyApiKey(req, { requiredScope: "servers:read" });
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const rl = await rateLimit(`v1_list:${String(auth.ctx.key._id)}`, 60, 60_000);
    if (!rl.success) {
        return NextResponse.json({ error: "Rate limit exceeded." }, { status: 429 });
    }

    await connectDB();
    const { key, user } = auth.ctx;
    const query: Record<string, any> = { ownerId: user.id, providerDeletedAt: null };
    if (key.allowedServerIds?.length) {
        query._id = { $in: key.allowedServerIds };
    }

    const servers = await Server.find(query)
        .select("name hostname status suspended ip cpu ram disk city country countryCode planLabel renewalDate expiresAt createdAt updatedAt")
        .sort({ createdAt: -1 })
        .lean();

    return NextResponse.json({
        servers: servers.map((s) => ({
            id: String(s._id),
            name: s.name,
            hostname: s.hostname || null,
            status: s.suspended ? "SUSPENDED" : s.status,
            suspended: Boolean(s.suspended),
            ip: s.ip || null,
            specs: {
                cpu: s.cpu || null,
                ram: s.ram || null,
                disk: s.disk || null,
            },
            location: {
                city: s.city || null,
                country: s.country || null,
                countryCode: s.countryCode || null,
            },
            plan: s.planLabel || null,
            renewalDate: s.renewalDate || s.expiresAt || null,
            createdAt: s.createdAt,
            updatedAt: s.updatedAt,
        })),
        count: servers.length,
    });
}
