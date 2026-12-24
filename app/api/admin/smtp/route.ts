import { adminAccess } from "@/lib/admin-access";
import { verifySmtp } from "@/lib/email";
export async function POST(req: Request) {
    const actor = await adminAccess(req);
    if (!actor || actor.machine) return Response.json({ error: "Unauthorized" }, { status: 403 });
    return Response.json({ status: await verifySmtp() });
}
