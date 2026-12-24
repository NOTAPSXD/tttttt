import { activeServer } from "@/lib/removal-policy";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { connectDB, Server, ServerShare, User } from "@/lib/db";
import { isAdmin } from "@/lib/permissions";
import { logAudit } from "@/lib/audit";
import { rateLimit } from "@/lib/rate-limit";
import { emailSchema, parseBody, z } from "@/lib/validation";

const createShareSchema = z.object({
    email: emailSchema,
    role: z.enum(["viewer", "operator"]).default("viewer"),
});

async function getAuthorizedServer(serverId: string, userId: string, role: string) {
    if (!mongoose.isValidObjectId(serverId)) return null;
    const admin = isAdmin(role);
    const query = admin ? { _id: serverId } : { _id: serverId, ownerId: userId };
    return Server.findOne({...query,...activeServer}).select("_id name ownerId").lean();
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    await connectDB();

    const server = await getAuthorizedServer(id, session.user.id, String(session.user.role));
    if (!server) return NextResponse.json({ error: "Server not found" }, { status: 404 });

    const shares = await ServerShare.find({ serverId: id, status: { $ne: "revoked" } })
        .populate("inviteeId", "name email")
        .sort({ createdAt: -1 })
        .lean();

    return NextResponse.json(
        shares.map((s: any) => ({
            id: String(s._id),
            serverId: String(s.serverId),
            inviteeId: s.inviteeId?._id ? String(s.inviteeId._id) : s.inviteeId ? String(s.inviteeId) : null,
            inviteeEmail: s.inviteeId?.email || s.inviteeEmail || "",
            inviteeName: s.inviteeId?.name || null,
            role: Array.isArray(s.permissions) && s.permissions.includes("operate") ? "operator" : "viewer",
            permissions: s.permissions || ["view"],
            status: s.status,
            createdAt: s.createdAt,
        }))
    );
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const rl = await rateLimit(`share:${session.user.id}`, 20, 60_000);
    if (!rl.success) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

    const { id } = await params;
    const parsed = await parseBody(req, createShareSchema);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

    await connectDB();
    const server = await getAuthorizedServer(id, session.user.id, String(session.user.role));
    if (!server) return NextResponse.json({ error: "Server not found" }, { status: 404 });

    const targetUser = await User.findOne({ emailLower: parsed.data.email })
        .select("_id name email status suspended")
        .lean();
    if (!targetUser) {
        return NextResponse.json({ error: "No user found with that email address" }, { status: 404 });
    }
    if (String(targetUser._id) === String(server.ownerId)) {
        return NextResponse.json({ error: "Cannot share a server with its owner" }, { status: 400 });
    }
    if (targetUser.status === "suspended" || targetUser.suspended) {
        return NextResponse.json({ error: "Cannot share with a suspended user" }, { status: 400 });
    }

    const permissions = parsed.data.role === "operator" ? ["view", "operate"] : ["view"];
    const share = await ServerShare.findOneAndUpdate(
        { serverId: id, inviteeId: targetUser._id },
        {
            $set: {
                inviteeEmail: targetUser.email,
                permissions,
                status: "accepted",
                createdBy: session.user.id,
            },
        },
        { upsert: true, new: true }
    ).lean();

    await logAudit(
        { id: session.user.id, role: String(session.user.role), email: session.user.email ?? undefined },
        "SERVER_SHARE_UPSERT",
        { id, type: "server", name: server.name },
        undefined,
        { inviteeEmail: targetUser.email, role: parsed.data.role }
    );

    return NextResponse.json(
        {
            id: String((share as any)._id),
            serverId: id,
            inviteeId: String(targetUser._id),
            inviteeEmail: targetUser.email,
            inviteeName: targetUser.name,
            role: parsed.data.role,
            permissions,
            status: "accepted",
        },
        { status: 201 }
    );
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    let shareId = req.nextUrl.searchParams.get("shareId") || "";
    if (!shareId) {
        try {
            const body = await req.json();
            shareId = String(body?.shareId || "");
        } catch {
            // ignore
        }
    }
    if (!mongoose.isValidObjectId(shareId)) {
        return NextResponse.json({ error: "Valid shareId is required" }, { status: 400 });
    }

    await connectDB();
    const server = await getAuthorizedServer(id, session.user.id, String(session.user.role));
    if (!server) return NextResponse.json({ error: "Server not found" }, { status: 404 });

    const deleted = await ServerShare.findOneAndDelete({ _id: shareId, serverId: id }).lean();
    if (!deleted) return NextResponse.json({ error: "Share not found" }, { status: 404 });

    await logAudit(
        { id: session.user.id, role: String(session.user.role), email: session.user.email ?? undefined },
        "SERVER_SHARE_DELETE",
        { id, type: "server", name: server.name },
        { shareId, inviteeEmail: (deleted as any).inviteeEmail },
        undefined
    );

    return NextResponse.json({ ok: true });
}
