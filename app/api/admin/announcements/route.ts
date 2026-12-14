import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { connectDB, Announcement } from "@/lib/db";
import { isAdmin } from "@/lib/permissions";
import { logAudit } from "@/lib/audit";
import { parseBody, z } from "@/lib/validation";

const createAnnouncementSchema = z.object({
    title: z.string().trim().min(1).max(160),
    body: z.string().trim().min(1).max(5000),
    scope: z.enum(["all", "client", "admin"]).default("all"),
    active: z.boolean().default(true),
    expiresAt: z.string().datetime().nullable().optional(),
});

const patchAnnouncementSchema = z.object({
    id: z.string().trim().min(1),
    title: z.string().trim().min(1).max(160).optional(),
    body: z.string().trim().min(1).max(5000).optional(),
    scope: z.enum(["all", "client", "admin"]).optional(),
    active: z.boolean().optional(),
    expiresAt: z.string().datetime().nullable().optional(),
});

export async function GET() {
    const session = await getServerSession(authOptions);
    if (!session || !isAdmin(String(session.user.role))) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectDB();
    const items = await Announcement.find({})
        .sort({ createdAt: -1 })
        .limit(100)
        .lean();

    return NextResponse.json(
        items.map((a: any) => ({
            id: String(a._id),
            title: a.title,
            body: a.body,
            active: !!a.active,
            scope: a.scope,
            createdBy: a.createdBy ? String(a.createdBy) : null,
            createdAt: a.createdAt,
            expiresAt: a.expiresAt || null,
        }))
    );
}

export async function POST(req: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session || !isAdmin(String(session.user.role))) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const parsed = await parseBody(req, createAnnouncementSchema);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

    await connectDB();
    const doc = await Announcement.create({
        title: parsed.data.title,
        body: parsed.data.body,
        scope: parsed.data.scope,
        active: parsed.data.active,
        createdBy: session.user.id,
        expiresAt: parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null,
    });

    await logAudit(
        { id: session.user.id, role: String(session.user.role), email: session.user.email ?? undefined },
        "ANNOUNCEMENT_CREATE",
        { id: String(doc._id), type: "announcement", name: doc.title }
    );

    return NextResponse.json(
        {
            id: String(doc._id),
            title: doc.title,
            body: doc.body,
            active: doc.active,
            scope: doc.scope,
            createdAt: doc.createdAt,
            expiresAt: doc.expiresAt || null,
        },
        { status: 201 }
    );
}

export async function PATCH(req: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session || !isAdmin(String(session.user.role))) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const parsed = await parseBody(req, patchAnnouncementSchema);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    if (!mongoose.isValidObjectId(parsed.data.id)) {
        return NextResponse.json({ error: "Invalid announcement id" }, { status: 400 });
    }

    await connectDB();
    const patch: Record<string, any> = {};
    if (parsed.data.title !== undefined) patch.title = parsed.data.title;
    if (parsed.data.body !== undefined) patch.body = parsed.data.body;
    if (parsed.data.scope !== undefined) patch.scope = parsed.data.scope;
    if (parsed.data.active !== undefined) patch.active = parsed.data.active;
    if (parsed.data.expiresAt !== undefined) {
        patch.expiresAt = parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null;
    }

    const updated = await Announcement.findByIdAndUpdate(parsed.data.id, { $set: patch }, { new: true }).lean();
    if (!updated) return NextResponse.json({ error: "Announcement not found" }, { status: 404 });

    await logAudit(
        { id: session.user.id, role: String(session.user.role), email: session.user.email ?? undefined },
        "ANNOUNCEMENT_UPDATE",
        { id: parsed.data.id, type: "announcement", name: (updated as any).title },
        undefined,
        patch
    );

    return NextResponse.json({
        id: String((updated as any)._id),
        title: (updated as any).title,
        body: (updated as any).body,
        active: !!(updated as any).active,
        scope: (updated as any).scope,
        createdAt: (updated as any).createdAt,
        expiresAt: (updated as any).expiresAt || null,
    });
}

export async function DELETE(req: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session || !isAdmin(String(session.user.role))) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let id = req.nextUrl.searchParams.get("id") || "";
    if (!id) {
        try {
            const body = await req.json();
            id = String(body?.id || "");
        } catch {
            // ignore
        }
    }
    if (!mongoose.isValidObjectId(id)) {
        return NextResponse.json({ error: "Valid id is required" }, { status: 400 });
    }

    await connectDB();
    const deleted = await Announcement.findByIdAndDelete(id).lean();
    if (!deleted) return NextResponse.json({ error: "Announcement not found" }, { status: 404 });

    await logAudit(
        { id: session.user.id, role: String(session.user.role), email: session.user.email ?? undefined },
        "ANNOUNCEMENT_DELETE",
        { id, type: "announcement", name: (deleted as any).title }
    );

    return NextResponse.json({ ok: true });
}
