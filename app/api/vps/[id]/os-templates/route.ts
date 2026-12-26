import { activeServer } from "@/lib/removal-policy";
import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { connectDB, Server } from "@/lib/db";
import { getAdapterForServer } from "@/lib/providers";
import { isAdmin } from "@/lib/permissions";
import { providerErrorToResponse } from "@/lib/audit";

export async function GET(
    _req: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) {
        return NextResponse.json({ error: "Server not found" }, { status: 404 });
    }

    await connectDB();
    const admin = isAdmin(String(session.user.role));
    const query = admin ? { _id: id } : { _id: id, ownerId: session.user.id };
    const server = await Server.findOne({ ...query, ...activeServer })
        .select("_id providerServerId providerType")
        .lean();

    if (!server) {
        return NextResponse.json({ error: "Server not found" }, { status: 404 });
    }

    try {
        const adapter = getAdapterForServer(server);
        if (typeof adapter.listOsTemplates !== "function") {
            return NextResponse.json(
                { templates: [], source: "unavailable" },
                { headers: { "Cache-Control": "private, max-age=30" } }
            );
        }

        const templates = await adapter.listOsTemplates(server.providerServerId);
        return NextResponse.json(
            {
                templates,
                source: templates.length > 0 ? "provider" : "unavailable",
            },
            { headers: { "Cache-Control": "private, max-age=60" } }
        );
    } catch (e) {
        const mapped = providerErrorToResponse(e);
        return NextResponse.json({ error: mapped.message, templates: [] }, { status: mapped.status });
    }
}
