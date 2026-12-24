import { activeServer } from "@/lib/removal-policy";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { connectDB, Server, Volume } from "@/lib/db";
import { isAdmin } from "@/lib/permissions";
import { logAudit } from "@/lib/audit";
import { rateLimit } from "@/lib/rate-limit";
import { parseBody, z } from "@/lib/validation";

const createVolumeSchema = z.object({
    name: z.string().trim().min(1).max(80),
    sizeGb: z.number().int().min(1).max(16384),
    type: z.enum(["root", "data"]).default("data"),
    mountPoint: z.string().trim().max(120).optional(),
});

const patchVolumeSchema = z.object({
    volumeId: z.string().trim().min(1),
    name: z.string().trim().min(1).max(80).optional(),
    sizeGb: z.number().int().min(1).max(16384).optional(),
    status: z.enum(["available", "attached"]).optional(),
    mountPoint: z.string().trim().max(120).nullable().optional(),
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

    const volumes = await Volume.find({ serverId: id })
        .select("name sizeGb type status mountPoint createdAt updatedAt")
        .sort({ createdAt: -1 })
        .lean();

    return NextResponse.json(
        volumes.map((v: any) => ({
            id: String(v._id),
            serverId: id,
            name: v.name,
            sizeGb: v.sizeGb,
            type: v.type,
            status: v.status,
            mountPoint: v.mountPoint || null,
            createdAt: v.createdAt,
            updatedAt: v.updatedAt,
        }))
    );
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const rl = await rateLimit(`volume:${session.user.id}`, 15, 60_000);
    if (!rl.success) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

    const { id } = await params;
    const parsed = await parseBody(req, createVolumeSchema);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

    await connectDB();
    const server = await getAuthorizedServer(id, session.user.id, String(session.user.role));
    if (!server) return NextResponse.json({ error: "Server not found" }, { status: 404 });
    if (server.suspended && !isAdmin(String(session.user.role))) {
        return NextResponse.json({ error: "Server is suspended" }, { status: 403 });
    }

    const doc = await Volume.create({
        serverId: id,
        userId: server.ownerId || session.user.id,
        name: parsed.data.name,
        sizeGb: parsed.data.sizeGb,
        type: parsed.data.type,
        status: "attached",
        mountPoint: parsed.data.mountPoint || (parsed.data.type === "root" ? "/" : null),
    });

    await logAudit(
        { id: session.user.id, role: String(session.user.role), email: session.user.email ?? undefined },
        "VOLUME_CREATE",
        { id, type: "server", name: server.name },
        undefined,
        { volumeId: String(doc._id), name: doc.name, sizeGb: doc.sizeGb }
    );

    return NextResponse.json(
        {
            id: String(doc._id),
            serverId: id,
            name: doc.name,
            sizeGb: doc.sizeGb,
            type: doc.type,
            status: doc.status,
            mountPoint: doc.mountPoint || null,
            createdAt: doc.createdAt,
        },
        { status: 201 }
    );
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    const parsed = await parseBody(req, patchVolumeSchema);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    if (!mongoose.isValidObjectId(parsed.data.volumeId)) {
        return NextResponse.json({ error: "Invalid volumeId" }, { status: 400 });
    }

    await connectDB();
    const server = await getAuthorizedServer(id, session.user.id, String(session.user.role));
    if (!server) return NextResponse.json({ error: "Server not found" }, { status: 404 });

    const existing = await Volume.findOne({ _id: parsed.data.volumeId, serverId: id }).lean();
    if (!existing) return NextResponse.json({ error: "Volume not found" }, { status: 404 });

    if (parsed.data.sizeGb !== undefined && parsed.data.sizeGb < (existing as any).sizeGb) {
        return NextResponse.json({ error: "Volume size cannot be shrunk" }, { status: 400 });
    }

    const patch: Record<string, any> = {};
    if (parsed.data.name !== undefined) patch.name = parsed.data.name;
    if (parsed.data.sizeGb !== undefined) patch.sizeGb = parsed.data.sizeGb;
    if (parsed.data.status !== undefined) patch.status = parsed.data.status;
    if (parsed.data.mountPoint !== undefined) patch.mountPoint = parsed.data.mountPoint;

    const updated = await Volume.findByIdAndUpdate(parsed.data.volumeId, { $set: patch }, { new: true }).lean();

    await logAudit(
        { id: session.user.id, role: String(session.user.role), email: session.user.email ?? undefined },
        "VOLUME_UPDATE",
        { id, type: "server", name: server.name },
        { volumeId: parsed.data.volumeId, sizeGb: (existing as any).sizeGb, status: (existing as any).status },
        patch
    );

    return NextResponse.json({
        id: String((updated as any)._id),
        serverId: id,
        name: (updated as any).name,
        sizeGb: (updated as any).sizeGb,
        type: (updated as any).type,
        status: (updated as any).status,
        mountPoint: (updated as any).mountPoint || null,
        updatedAt: (updated as any).updatedAt,
    });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;
    let volumeId = req.nextUrl.searchParams.get("volumeId") || "";
    if (!volumeId) {
        try {
            const body = await req.json();
            volumeId = String(body?.volumeId || "");
        } catch {
            // ignore
        }
    }
    if (!mongoose.isValidObjectId(volumeId)) {
        return NextResponse.json({ error: "Valid volumeId is required" }, { status: 400 });
    }

    await connectDB();
    const server = await getAuthorizedServer(id, session.user.id, String(session.user.role));
    if (!server) return NextResponse.json({ error: "Server not found" }, { status: 404 });

    const existing = await Volume.findOne({ _id: volumeId, serverId: id }).lean();
    if (!existing) return NextResponse.json({ error: "Volume not found" }, { status: 404 });
    if ((existing as any).type === "root") {
        return NextResponse.json({ error: "Root volume cannot be deleted" }, { status: 400 });
    }

    await Volume.deleteOne({ _id: volumeId, serverId: id });

    await logAudit(
        { id: session.user.id, role: String(session.user.role), email: session.user.email ?? undefined },
        "VOLUME_DELETE",
        { id, type: "server", name: server.name },
        { volumeId, name: (existing as any).name }
    );

    return NextResponse.json({ ok: true });
}
