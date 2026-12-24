import { createHash } from "node:crypto";
import { connectDB, PasswordResetToken } from "@/lib/db";

export async function POST(req: Request) {
    const body = await req.json().catch(() => null);
    if (typeof body?.token !== "string" || !/^[a-f0-9]{64}$/.test(body.token))
        return Response.json({ valid: false });
    await connectDB();
    const token = createHash("sha256").update(body.token).digest("hex");
    const active = await PasswordResetToken.exists({ token, used: false, expiresAt: { $gt: new Date() } });
    return Response.json({ valid: Boolean(active) }, { headers: { "Cache-Control": "no-store" } });
}
