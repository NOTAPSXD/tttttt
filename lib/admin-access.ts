import { timingSafeEqual } from "node:crypto";
import { getServerSession } from "next-auth";
import { authOptions } from "./auth";
import { isAdmin } from "./permissions";
import { connectDB, User } from "./db";
import { verifyApiKey } from "./api-keys";

export function validAdminKey(header: string, key = process.env.PANEL_ADMIN_API_KEY) {
    if (!key || key.length < 32 || !header.startsWith("Bearer ")) return false;
    const supplied = Buffer.from(header.slice(7));
    const expected = Buffer.from(key);
    return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

// Accepts:
// 1. Legacy env key (`PANEL_ADMIN_API_KEY` + `PANEL_ADMIN_USER_ID`)
// 2. DB-backed admin API key (`ch_admin_...` via Authorization: Bearer or x-api-key)
// 3. Authenticated admin browser session
export async function adminAccess(req: Request, requiredScope?: string) {
    const header = req.headers.get("authorization");
    const xApiKey = req.headers.get("x-api-key");

    // 1. Check DB-backed admin API key first if prefixed with ch_
    const candidate = (header && /^Bearer\s+ch_/i.test(header))
        ? header.replace(/^Bearer\s+/i, "").trim()
        : (xApiKey && xApiKey.startsWith("ch_") ? xApiKey.trim() : null);

    if (candidate) {
        const res = await verifyApiKey(req, { requireAdmin: true, requiredScope });
        if (!res.ok) return null;
        return {
            machine: true,
            apiKeyId: String(res.ctx.key._id),
            user: {
                id: res.ctx.user.id,
                role: res.ctx.user.role,
                email: res.ctx.user.email,
            },
        };
    }

    // 2. Legacy env key fallback
    const machine = header !== null;
    if (machine && !validAdminKey(header)) return null;
    const id = machine ? process.env.PANEL_ADMIN_USER_ID : (await getServerSession(authOptions))?.user?.id;
    if (!id || !/^[a-f0-9]{24}$/i.test(id)) return null;
    await connectDB();
    const actor = await User.findById(id).select("role suspended status email").lean();
    if (!actor || actor.suspended || actor.status === "suspended" || !isAdmin(actor.role)) return null;
    return { machine, user: { id, role: actor.role, email: actor.email } };
}
