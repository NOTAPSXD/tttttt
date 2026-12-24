import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { connectDB, Server } from "@/lib/db";

export async function GET() {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return Response.json([], { status: 401 });
    await connectDB();
    const rows = await Server.find({ ownerId: session.user.id, providerDeletedAt: null, missingSince: null })
        .select("name ip")
        .sort({ bookmarked: -1, createdAt: -1 })
        .lean();
    return Response.json(
        rows.map((s) => ({ id: String(s._id), name: s.name, ip: s.ip || "" })),
        { headers: { "Cache-Control": "private, no-store" } },
    );
}
