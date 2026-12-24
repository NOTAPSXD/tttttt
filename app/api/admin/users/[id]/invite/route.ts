import { adminAccess } from "@/lib/admin-access";
import { accountMail } from "@/lib/account-mail";
import { User } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const actor = await adminAccess(req);
    if (!actor) return Response.json({ error: "Unauthorized" }, { status: 403 });
    const { id } = await params;
    if (!/^[a-f0-9]{24}$/i.test(id)) return Response.json({ error: "Invalid account." }, { status: 400 });
    const user = await User.findById(id).select("name email role suspended status").lean();
    if (!user || user.suspended || user.status === "suspended" || user.role !== "CLIENT")
        return Response.json({ error: "Active client required." }, { status: 400 });
    if (!(await rateLimit("invite_" + id, 3, 3600000)).success)
        return Response.json({ error: "Invite limit reached. Try again in one hour." }, { status: 429 });
    const emailed = await accountMail({ id, name: user.name, email: user.email }, true, actor.user.id).catch(
        () => false,
    );
    return Response.json({ emailed }, { status: emailed ? 200 : 502 });
}
