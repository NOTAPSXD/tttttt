import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { connectDB, Announcement } from "@/lib/db";
import { isAdmin } from "@/lib/permissions";

export async function GET() {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectDB();
    const admin = isAdmin(String(session.user.role));
    const scopes = admin ? ["all", "admin"] : ["all", "client"];
    const now = new Date();

    const items = await Announcement.find({
        active: true,
        scope: { $in: scopes },
        $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    })
        .select("title body scope createdAt expiresAt")
        .sort({ createdAt: -1 })
        .limit(20)
        .lean();

    return NextResponse.json(
        items.map((a: any) => ({
            id: String(a._id),
            title: a.title,
            body: a.body,
            scope: a.scope,
            createdAt: a.createdAt,
            expiresAt: a.expiresAt || null,
        }))
    );
}
