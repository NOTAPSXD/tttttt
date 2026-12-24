import { NextResponse } from "next/server";
import { adminAccess } from "@/lib/admin-access";
import { panelOrigin } from "@/lib/account-mail";
import { connectDB, Server, User } from "@/lib/db";
import { assignServer } from "@/lib/ownership";
import { getAdapter, normalizeProviderType } from "@/lib/providers";
import { isAdmin } from "@/lib/permissions";
import { sendEmail, htmlText } from "@/lib/email";
import { parseBody, assignSchema } from "@/lib/validation";
import { invalidateClientCache } from "@/lib/client-data";

export async function POST(req: Request) {
    const session = await adminAccess(req);
    if (!session || !isAdmin(String(session.user.role)))
        return new NextResponse("Unauthorized", { status: 403 });

    try {
        await connectDB();
        const parsed = await parseBody(req, assignSchema);
        if (!parsed.ok) return new NextResponse(parsed.error, { status: 400 });
        const { providerServerId, legacyServerId, userId, reason, notify } = parsed.data;

        const { serverId, expectedOwnerId } = parsed.data;
        const providerType = normalizeProviderType(parsed.data.providerType);
        let resolvedId = String(providerServerId || legacyServerId || "");
        if (serverId && resolvedId)
            return NextResponse.json({ error: "Specify one server identifier." }, { status: 400 });
        if (!serverId && providerType === "provider_c") resolvedId = "c:" + resolvedId.replace(/^c:/, "");
        if (
            !serverId &&
            !(
                providerType === "provider_c"
                    ? /^c:[1-9]\d*$/
                    : providerType === "manual"
                      ? /^[\w.-]+$/
                      : /^[1-9]\d*$/
            ).test(resolvedId)
        ) {
            return NextResponse.json({ error: "Invalid server identifier." }, { status: 400 });
        }
        if (!/^[a-f0-9]{24}$/i.test(userId))
            return NextResponse.json({ error: "Invalid account." }, { status: 400 });
        let server = serverId
            ? await Server.findById(serverId)
            : await Server.findOne({ providerServerId: resolvedId });
        if (serverId && !server) return NextResponse.json({ error: "Server not found." }, { status: 404 });
        if (
            server &&
            (!serverId || parsed.data.providerType) &&
            normalizeProviderType(server.providerType) !== providerType
        ) {
            return NextResponse.json({ error: "Server ID belongs to another cluster." }, { status: 409 });
        }
        if (server?.providerDeletedAt || server?.missingSince)
            return NextResponse.json({ error: "Server missing from inventory." }, { status: 409 });
        if (!server) {
            if (
                !(await User.exists({ _id: userId, suspended: { $ne: true }, status: { $ne: "suspended" } }))
            ) {
                return NextResponse.json({ error: "Account unavailable." }, { status: 400 });
            }
            const adapter = getAdapter(providerType);
            const upstream = await adapter.getUpstream(resolvedId);
            if (!upstream) return new NextResponse("Server not found on the provider", { status: 404 });

            const name = upstream.name || upstream.hostname || `Server-${resolvedId}`;
            const ip =
                upstream.ip ||
                upstream.network?.primary?.ipv4?.[0]?.address ||
                upstream.network?.primary?.ipv4?.[0] ||
                "";
            server = await Server.create({
                providerServerId: resolvedId,
                providerType,
                lastSeenAt: new Date(),
                upstreamHost: String(upstream.hostname || name).toLowerCase(),
                upstreamUuid: typeof upstream.uuid === "string" && /^[a-f0-9-]{24,64}$/i.test(upstream.uuid) ? upstream.uuid : null,
                name: String(name),
                ip: String(ip),
                ipLower: ip ? String(ip).toLowerCase() : undefined,
                status:
                    upstream.state?.running === true || upstream.status === "RUNNING" ? "RUNNING" : "UNKNOWN",
                ownerId: null,
            });
        }

        const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || undefined;
        const result = await assignServer({
            serverId: String(server._id),
            toUserId: userId,
            expectedOwnerId,
            actor: {
                id: session.user.id,
                role: String(session.user.role),
                email: session.user.email ?? undefined,
            },
            reason,
            ip,
        });

        if (!result.ok) {
            return NextResponse.json({ error: result.error }, { status: result.status });
        }

        const previous = server.ownerId ? String(server.ownerId) : null;
        if (previous) invalidateClientCache(previous, result.serverId);
        invalidateClientCache(userId, result.serverId);

        let emailed = false;
        if (notify && result.status !== "unchanged") {
            const origin = panelOrigin();
            const recipient = await User.findById(userId)
                .select("email")
                .lean()
                .catch(() => null);
            if (origin && recipient?.email) {
                emailed = await sendEmail(
                    recipient.email,
                    "CrateHost · Server assigned",
                    "<h2>Server assigned</h2><p>" +
                        htmlText(server.name) +
                        ' is now available in your account.</p><a href="' +
                        origin +
                        "/client/servers/" +
                        result.serverId +
                        '">Manage server</a>',
                    session.user.id,
                ).catch(() => false);
            }
        }
        return NextResponse.json({
            success: true,
            emailed,
            status: result.status,
            server: {
                id: result.serverId,
                ownerId: result.ownerId,
            },
        });
    } catch (e) {
        console.error("assign error:", e);
        return new NextResponse("Internal Server Error", { status: 500 });
    }
}
