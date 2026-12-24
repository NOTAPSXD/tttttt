import { activeServer } from "@/lib/removal-policy";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { connectDB, FirewallRule, Server } from "@/lib/db";
import { isAdmin } from "@/lib/permissions";
import { logAudit } from "@/lib/audit";
import { rateLimit } from "@/lib/rate-limit";
import { parseBody, z } from "@/lib/validation";

const createFirewallRuleSchema = z.object({
    direction: z.enum(["ingress", "egress"]).default("ingress"),
    protocol: z.enum(["tcp", "udp", "icmp", "all"]).default("tcp"),
    portRange: z.string().trim().min(1).max(32),
    cidr: z.string().trim().min(3).max(64),
    action: z.enum(["allow", "deny"]).default("allow"),
    description: z.string().trim().max(200).optional(),
});

async function getAuthorizedServer(serverId: string, userId: string, role: string) {
    if (!mongoose.isValidObjectId(serverId)) return null;
    const admin = isAdmin(role);
    const query = admin ? { _id: serverId } : { _id: serverId, ownerId: userId };
    return Server.findOne({...query,...activeServer}).select("_id name ownerId suspended").lean();
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    await connectDB();

    const server = await getAuthorizedServer(id, session.user.id, String(session.user.role));
    if (!server) return NextResponse.json({ error: "Server not found" }, { status: 404 });

    const rules = await FirewallRule.find({ serverId: id })
        .select("direction protocol portRange cidr action description createdAt")
        .sort({ direction: 1, createdAt: -1 })
        .lean();

    return NextResponse.json(
        rules.map((r: any) => ({
            id: String(r._id),
            serverId: id,
            direction: r.direction,
            protocol: r.protocol,
            portRange: r.portRange,
            cidr: r.cidr,
            action: r.action,
            description: r.description || "",
            createdAt: r.createdAt,
        }))
    );
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const rl = await rateLimit(`fw:${session.user.id}`, 25, 60_000);
    if (!rl.success) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

    const { id } = await params;
    const parsed = await parseBody(req, createFirewallRuleSchema);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

    await connectDB();
    const server = await getAuthorizedServer(id, session.user.id, String(session.user.role));
    if (!server) return NextResponse.json({ error: "Server not found" }, { status: 404 });

    const doc = await FirewallRule.create({
        serverId: id,
        userId: server.ownerId || session.user.id,
        ...parsed.data,
    });

    await logAudit(
        { id: session.user.id, role: String(session.user.role), email: session.user.email ?? undefined },
        "FIREWALL_RULE_CREATE",
        { id, type: "server", name: server.name },
        undefined,
        { ruleId: String(doc._id), ...parsed.data }
    );

    return NextResponse.json(
        {
            id: String(doc._id),
            serverId: id,
            direction: doc.direction,
            protocol: doc.protocol,
            portRange: doc.portRange,
            cidr: doc.cidr,
            action: doc.action,
            description: doc.description || "",
            createdAt: doc.createdAt,
        },
        { status: 201 }
    );
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    let ruleId = req.nextUrl.searchParams.get("ruleId") || "";
    if (!ruleId) {
        try {
            const body = await req.json();
            ruleId = String(body?.ruleId || "");
        } catch {
            // ignore
        }
    }
    if (!mongoose.isValidObjectId(ruleId)) {
        return NextResponse.json({ error: "Valid ruleId is required" }, { status: 400 });
    }

    await connectDB();
    const server = await getAuthorizedServer(id, session.user.id, String(session.user.role));
    if (!server) return NextResponse.json({ error: "Server not found" }, { status: 404 });

    const deleted = await FirewallRule.findOneAndDelete({ _id: ruleId, serverId: id }).lean();
    if (!deleted) return NextResponse.json({ error: "Firewall rule not found" }, { status: 404 });

    await logAudit(
        { id: session.user.id, role: String(session.user.role), email: session.user.email ?? undefined },
        "FIREWALL_RULE_DELETE",
        { id, type: "server", name: server.name },
        { ruleId, portRange: (deleted as any).portRange, cidr: (deleted as any).cidr }
    );

    return NextResponse.json({ ok: true });
}
