import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { connectDB, Server, User } from "@/lib/db";
import { isAdmin } from "@/lib/permissions";
import { getAdapter } from "@/lib/providers";

export async function GET(req: Request) {
    const session = await getServerSession(authOptions);
    if (!session || !isAdmin(String(session.user.role))) {
        return new NextResponse("Unauthorized", { status: 403 });
    }

    try {
        await connectDB();
        const adapter = getAdapter("virtualizor");
        const upstream = await adapter.listUpstream().catch(() => []);

        // Also fetch mapped DB servers
        const dbServers = await Server.find({ providerType: "virtualizor" }).populate("ownerId").lean();
        const mapped = dbServers.map((s: any) => ({
            id: String(s._id),
            providerServerId: s.providerServerId,
            name: s.name,
            ip: s.ip,
            status: s.status,
            renewalDate: s.renewalDate,
            owner: s.ownerId ? { id: String(s.ownerId._id), name: s.ownerId.name, email: s.ownerId.email } : null,
        }));

        return NextResponse.json({
            success: true,
            upstream,
            mapped,
        });
    } catch (e: any) {
        console.error("[api:admin:ateex:GET]", e);
        return NextResponse.json({ error: e?.message || "Internal Error" }, { status: 500 });
    }
}

export async function POST(req: Request) {
    const session = await getServerSession(authOptions);
    if (!session || !isAdmin(String(session.user.role))) {
        return new NextResponse("Unauthorized", { status: 403 });
    }

    try {
        await connectDB();
        const body = await req.json().catch(() => ({}));
        const svs = String(body.svs || "").trim();

        if (!svs) {
            return NextResponse.json({ error: "SVS (VPS ID) is required" }, { status: 400 });
        }

        // Fetch VPS info from Virtualizor
        const adapter = getAdapter("virtualizor");
        const upstream = await adapter.getUpstream(svs);

        if (!upstream) {
            return NextResponse.json({ error: `Could not fetch VPS ${svs} from Ateex Cloud. Verify the ID.` }, { status: 404 });
        }

        const name = upstream.name || upstream.hostname || `Ateex-VPS-${svs}`;
        const ip = upstream.ip || "";

        let server = await Server.findOne({ providerServerId: svs });
        if (!server) {
            server = await Server.create({
                providerServerId: svs,
                providerType: "virtualizor",
                name: String(name),
                ip: String(ip),
                ipLower: ip ? String(ip).toLowerCase() : undefined,
                status: upstream.status === "RUNNING" ? "RUNNING" : "UNKNOWN",
                ownerId: null,
            });
        } else {
            // Update providerType and details if it was previously unmapped
            server.providerType = "virtualizor";
            server.name = String(name);
            if (ip) {
                server.ip = String(ip);
                server.ipLower = String(ip).toLowerCase();
            }
            await server.save();
        }

        return NextResponse.json({
            success: true,
            server: {
                id: String(server._id),
                providerServerId: server.providerServerId,
                name: server.name,
                ip: server.ip,
                status: server.status,
            },
        });
    } catch (e: any) {
        console.error("[api:admin:ateex:POST]", e);
        return NextResponse.json({ error: e?.message || "Failed to import VPS" }, { status: 500 });
    }
}
