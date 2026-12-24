import { activeServer } from "@/lib/removal-policy";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { connectDB, Server } from "@/lib/db";
import { isAdmin } from "@/lib/permissions";
import { logAudit } from "@/lib/audit";
import { parseBody, serverSettingsSchema } from "@/lib/validation";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

        await connectDB();
        const { id } = await params;
        const parsed = await parseBody(req, serverSettingsSchema);
        if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
        const { name, hostname } = parsed.data;

        const server: any = await Server.findOne({_id:id,...activeServer});
        if (!server) return NextResponse.json({ error: "Server not found" }, { status: 404 });

        const admin = isAdmin(String(session.user.role));

        // Clients can only modify their own servers.
        if (!admin && String(server.ownerId || "") !== session.user.id) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        const patch: Record<string, any> = { name: name.trim() };
        if (hostname && typeof hostname === "string" && hostname.trim()) patch.hostname = hostname.trim();

        const updatedServer = await Server.findOneAndUpdate({_id:id,...activeServer,ownerId:server.ownerId}, patch, { new: true });

        const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || undefined;
        await logAudit(
            { id: session.user.id, role: String(session.user.role), email: session.user.email ?? undefined },
            "SERVER_SETTINGS_UPDATED",
            { id, type: "server", name: server.name },
            { name: server.name },
            patch,
            { ip }
        );

        if (!updatedServer) return NextResponse.json({error:"Server no longer available"},{status:409});
        return NextResponse.json({ success: true, server: {id, name:updatedServer.name,hostname:updatedServer.hostname} });
    } catch (error) {
        console.error("Error updating settings:", error);
        const errorMessage = error instanceof Error ? error.message : "Failed to update settings";
        return NextResponse.json({ error: errorMessage }, { status: 500 });
    }
}