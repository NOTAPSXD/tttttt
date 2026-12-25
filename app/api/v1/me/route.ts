import { NextResponse } from "next/server";
import { verifyApiKey } from "@/lib/api-keys";
import { Server, connectDB } from "@/lib/db";

export async function GET(req: Request) {
    const auth = await verifyApiKey(req);
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    await connectDB();
    const { key, user } = auth.ctx;
    const query: Record<string, any> = { ownerId: user.id, providerDeletedAt: null };
    if (key.allowedServerIds?.length) {
        query._id = { $in: key.allowedServerIds };
    }
    const serverCount = await Server.countDocuments(query);

    return NextResponse.json({
        user: {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
        },
        key: {
            id: String(key._id),
            name: key.name,
            prefix: key.prefix,
            kind: key.kind,
            scopes: key.scopes,
            restrictedToServers: key.allowedServerIds?.length || 0,
            expiresAt: key.expiresAt || null,
        },
        serverCount,
    });
}
