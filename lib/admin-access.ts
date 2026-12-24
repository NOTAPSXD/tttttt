import { timingSafeEqual } from "node:crypto";
import { getServerSession } from "next-auth";
import { authOptions } from "./auth";
import { isAdmin } from "./permissions";
import { connectDB, User } from "./db";

export function validAdminKey(header: string, key = process.env.PANEL_ADMIN_API_KEY) {
    if (!key || key.length < 32 || !header.startsWith("Bearer ")) return false;
    const supplied = Buffer.from(header.slice(7));
    const expected = Buffer.from(key);
    return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

// Explicitly opt in on the account, inventory and assignment routes only.
export async function adminAccess(req: Request) {
    const header = req.headers.get("authorization");
    const machine = header !== null;
    if (machine && !validAdminKey(header)) return null;
    const id = machine ? process.env.PANEL_ADMIN_USER_ID : (await getServerSession(authOptions))?.user?.id;
    if (!id || !/^[a-f0-9]{24}$/i.test(id)) return null;
    await connectDB();
    const actor = await User.findById(id).select("role suspended status email").lean();
    if (!actor || actor.suspended || actor.status === "suspended" || !isAdmin(actor.role)) return null;
    return { machine, user: { id, role: actor.role, email: actor.email } };
}
