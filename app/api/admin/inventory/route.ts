import { adminAccess } from "@/lib/admin-access";
import { inventory } from "@/lib/admin-inventory";
export async function GET(req: Request) {
    if (!(await adminAccess(req))) return Response.json({ error: "Unauthorized" }, { status: 403 });
    return Response.json(await inventory(), { headers: { "Cache-Control": "private, no-store" } });
}
