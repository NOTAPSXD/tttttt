import { activeServer } from "@/lib/removal-policy";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { connectDB, Server, Snapshot, User } from "@/lib/db";
import { isAdmin } from "@/lib/permissions";
import { logAudit } from "@/lib/audit";
import { rateLimit } from "@/lib/rate-limit";
import { parseBody, z } from "@/lib/validation";

const createSnapshotSchema = z.object({
    name: z.string().trim().min(1).max(80),
    description: z.string().trim().max(240).optional(),
});

const revertSnapshotSchema = z.object({
    snapshotId: z.string().trim().min(1),
    action: z.literal("revert"),
});

async function getAuthorizedServer(serverId: string, userId: string, role: string) {
    if (!mongoose.isValidObjectId(serverId)) return null;
    const admin = isAdmin(role);
    const query = admin ? { _id: serverId } : { _id: serverId, ownerId: userId };
    return Server.findOne({...query,...activeServer}).select("_id name ownerId disk suspended").lean();
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    await connectDB();

    const server = await getAuthorizedServer(id, session.user.id, String(session.user.role));
    if (!server) return NextResponse.json({ error: "Server not found" }, { status: 404 });

    const snapshots = await Snapshot.find({ serverId: id })
        .select("name description sizeGb status createdAt")
        .sort({ createdAt: -1 })
        .lean();

    return NextResponse.json(
        snapshots.map((s: any) => ({
            id: String(s._id),
            serverId: id,
            name: s.name,
            description: s.description || "",
            sizeGb: s.sizeGb,
            status: s.status,
            createdAt: s.createdAt,
        }))
    );
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const rl = await rateLimit(`snapshot:${session.user.id}`, 10, 60_000);
    if (!rl.success) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

    const { id } = await params;
    const parsed = await parseBody(req, createSnapshotSchema);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

    await connectDB();
    const server = await getAuthorizedServer(id, session.user.id, String(session.user.role));
    if (!server) return NextResponse.json({ error: "Server not found" }, { status: 404 });
    if (server.suspended && !isAdmin(String(session.user.role))) {
        return NextResponse.json({ error: "Server is suspended" }, { status: 403 });
    }

    const ownerId = server.ownerId || session.user.id;
    const [ownerDoc, existingCount] = await Promise.all([
        User.findById(ownerId).select("quotas").lean(),
        Snapshot.countDocuments({ userId: ownerId }),
    ]);

    const maxSnapshots = (ownerDoc as any)?.quotas?.maxSnapshots;
    if (typeof maxSnapshots === "number" && maxSnapshots >= 0 && existingCount >= maxSnapshots) {
        return NextResponse.json(
            { error: `Snapshot quota reached (${existingCount}/${maxSnapshots})` },
            { status: 403 }
        );
    }

    const parsedDisk = parseFloat(String(server.disk || "0")) || 0;
    const doc = await Snapshot.create({
        serverId: id,
        userId: ownerId,
        name: parsed.data.name,
        description: parsed.data.description,
        sizeGb: parsedDisk,
        status: "ready",
    });

    await logAudit(
        { id: session.user.id, role: String(session.user.role), email: session.user.email ?? undefined },
        "SNAPSHOT_CREATE",
        { id, type: "server", name: server.name },
        undefined,
        { snapshotId: String(doc._id), name: doc.name }
    );

    return NextResponse.json(
        {
            id: String(doc._id),
            serverId: id,
            name: doc.name,
            description: doc.description || "",
            sizeGb: doc.sizeGb,
            status: doc.status,
            createdAt: doc.createdAt,
        },
        { status: 201 }
    );
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const rl = await rateLimit(`snapshot-revert:${session.user.id}`, 5, 60_000);
    if (!rl.success) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

    const { id } = await params;
    const parsed = await parseBody(req, revertSnapshotSchema);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    if (!mongoose.isValidObjectId(parsed.data.snapshotId)) {
        return NextResponse.json({ error: "Invalid snapshotId" }, { status: 400 });
    }

    await connectDB();
    const server = await getAuthorizedServer(id, session.user.id, String(session.user.role));
    if (!server) return NextResponse.json({ error: "Server not found" }, { status: 404 });

    const snap = await Snapshot.findOne({ _id: parsed.data.snapshotId, serverId: id }).lean();
    if (!snap) return NextResponse.json({ error: "Snapshot not found" }, { status: 404 });

    await logAudit(
        { id: session.user.id, role: String(session.user.role), email: session.user.email ?? undefined },
        "SNAPSHOT_REVERT",
        { id, type: "server", name: server.name },
        undefined,
        { snapshotId: parsed.data.snapshotId, name: (snap as any).name }
    );

    return NextResponse.json({
        ok: true,
        revertedTo: {
            id: String((snap as any)._id),
            name: (snap as any).name,
        },
    });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    let snapshotId = req.nextUrl.searchParams.get("snapshotId") || "";
    if (!snapshotId) {
        try {
            const body = await req.json();
            snapshotId = String(body?.snapshotId || "");
        } catch {
            // ignore
        }
    }
    if (!mongoose.isValidObjectId(snapshotId)) {
        return NextResponse.json({ error: "Valid snapshotId is required" }, { status: 400 });
    }

    await connectDB();
    const server = await getAuthorizedServer(id, session.user.id, String(session.user.role));
    if (!server) return NextResponse.json({ error: "Server not found" }, { status: 404 });

    const deleted = await Snapshot.findOneAndDelete({ _id: snapshotId, serverId: id }).lean();
    if (!deleted) return NextResponse.json({ error: "Snapshot not found" }, { status: 404 });

    await logAudit(
        { id: session.user.id, role: String(session.user.role), email: session.user.email ?? undefined },
        "SNAPSHOT_DELETE",
        { id, type: "server", name: server.name },
        { snapshotId, name: (deleted as any).name }
    );

    return NextResponse.json({ ok: true });
}
