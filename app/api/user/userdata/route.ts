import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { connectDB, UserData } from "@/lib/db";
import { logAudit } from "@/lib/audit";
import { rateLimit } from "@/lib/rate-limit";
import { parseBody, z } from "@/lib/validation";

const createUserDataSchema = z.object({
    name: z.string().trim().min(1, { error: "Name is required" }).max(80),
    content: z.string().min(1, { error: "Content is required" }).max(32768),
    description: z.string().trim().max(240).optional(),
});

export async function GET() {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await connectDB();
    const items = await UserData.find({ userId: session.user.id })
        .select("name content description createdAt")
        .sort({ createdAt: -1 })
        .lean();

    return NextResponse.json(
        items.map((d: any) => ({
            id: String(d._id),
            name: d.name,
            content: d.content,
            description: d.description || "",
            createdAt: d.createdAt,
        }))
    );
}

export async function POST(req: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const rl = await rateLimit(`userdata:${session.user.id}`, 20, 60_000);
    if (!rl.success) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

    const parsed = await parseBody(req, createUserDataSchema);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

    await connectDB();
    const doc = await UserData.create({
        userId: session.user.id,
        name: parsed.data.name,
        content: parsed.data.content,
        description: parsed.data.description,
    });

    await logAudit(
        { id: session.user.id, role: String(session.user.role), email: session.user.email ?? undefined },
        "USERDATA_CREATE",
        { id: String(doc._id), type: "userdata", name: doc.name }
    );

    return NextResponse.json(
        {
            id: String(doc._id),
            name: doc.name,
            content: doc.content,
            description: doc.description || "",
            createdAt: doc.createdAt,
        },
        { status: 201 }
    );
}

export async function DELETE(req: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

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
    const deleted = await UserData.findOneAndDelete({ _id: id, userId: session.user.id }).lean();
    if (!deleted) return NextResponse.json({ error: "UserData snippet not found" }, { status: 404 });

    await logAudit(
        { id: session.user.id, role: String(session.user.role), email: session.user.email ?? undefined },
        "USERDATA_DELETE",
        { id, type: "userdata", name: (deleted as any).name }
    );

    return NextResponse.json({ ok: true });
}
