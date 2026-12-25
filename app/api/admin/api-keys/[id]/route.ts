import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import mongoose from "mongoose";
import { authOptions } from "@/lib/auth";
import { ApiKey, connectDB } from "@/lib/db";
import { isAdmin } from "@/lib/permissions";
import { logAudit } from "@/lib/audit";

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id || !isAdmin(String(session.user.role))) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) {
        return NextResponse.json({ error: "Invalid key ID." }, { status: 400 });
    }

    await connectDB();
    const key = await ApiKey.findById(id);
    if (!key) return NextResponse.json({ error: "API key not found." }, { status: 404 });

    if (!key.revokedAt) {
        key.revokedAt = new Date();
        await key.save();

        await logAudit(
            { id: session.user.id, role: String(session.user.role), email: session.user.email ?? undefined },
            "ADMIN_API_KEY_REVOKED",
            { id: String(key._id), type: "api_key", name: key.name },
            { prefix: key.prefix, revokedAt: null },
            { prefix: key.prefix, revokedAt: key.revokedAt },
            { ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || undefined }
        );
    }

    return NextResponse.json({ success: true, id: String(key._id), revokedAt: key.revokedAt });
}
