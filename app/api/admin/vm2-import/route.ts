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
        const third = new URL(req.url).searchParams.get('vm') === '3';
        const provider = third ? 'provider_c' : 'provider_b';
        const adapter = getAdapter(provider);
        const upstream = await adapter.listUpstream().catch(() => []);

        // Also fetch mapped DB servers
        const dbServers = await Server.find({ providerType: { $in: third ? [provider] : [provider,"virtualizor"] } }).populate("ownerId","name email role status suspended").lean();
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
        console.error("[api:admin:vm2:GET]", e);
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

        if (!/^[1-9]\d*$/.test(svs)) {
            return NextResponse.json({ error: "SVS (VPS ID) is required" }, { status: 400 });
        }

        // Fetch VPS info from selected cluster
        const third = new URL(req.url).searchParams.get('vm') === '3';
        const provider = third ? 'provider_c' : 'provider_b';
        const adapter = getAdapter(provider);
        const upstream = await adapter.getUpstream(svs);

        if (!upstream) {
            return NextResponse.json({ error: `Could not fetch VPS ${svs} from the selected cluster. Verify the ID.` }, { status: 404 });
        }

        const name = upstream.name || upstream.hostname || `VPS-${svs}`;
        const ip = upstream.ip || "";

        // IDs are only unique inside a provider, but the database index is
        // global. Never convert an existing different-cluster/manual record into a
        // secondary-cluster one just because the numeric ID happens to match.
        let server = await Server.findOne({ providerServerId: upstream.id, providerType: { $in: third ? [provider] : [provider,"virtualizor"] } });
        if(server?.providerDeletedAt || server?.missingSince) return NextResponse.json({error:"Review this server in Removed Servers."},{status:409});
        if (!server) {
            const conflict = await Server.findOne({ providerServerId: upstream.id }).lean();
            if (conflict) {
                return NextResponse.json(
                    { error: `SVS ${svs} is already used by a ${(conflict as any).providerType || "different"} server.` },
                    { status: 409 }
                );
            }

            server = await Server.create({
                providerServerId: upstream.id,
                providerType: provider,
                lastSeenAt: new Date(),
                upstreamHost: String(upstream.hostname || name).toLowerCase(),
                upstreamUuid: typeof upstream.uuid === "string" && /^[a-f0-9-]{24,64}$/i.test(upstream.uuid) ? upstream.uuid : null,
                name: String(name),
                ip: String(ip),
                ipLower: ip ? String(ip).toLowerCase() : undefined,
                status: upstream.status === "RUNNING" ? "RUNNING" : "UNKNOWN",
                ownerId: null,
            });
        } else {
            // Update providerType and details if it was previously unmapped
            server.providerType = provider;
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
        console.error("[api:admin:vm2:POST]", e);
        return NextResponse.json({ error: e?.message || "Failed to import VPS" }, { status: 500 });
    }
}
