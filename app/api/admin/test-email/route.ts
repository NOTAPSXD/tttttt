import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { isAdmin } from "@/lib/permissions";
import { emailSchema } from "@/lib/validation";
import { sendEmail } from "@/lib/email";

export async function POST(req: Request) {
    const session = await getServerSession(authOptions);
    if (!session || !isAdmin(session.user.role)) {
        return new NextResponse("Unauthorized", { status: 401 });
    }

    const parsed = emailSchema.safeParse((await req.json().catch(() => null))?.email);
    if (!parsed.success) return new NextResponse("Email required", { status: 400 });

    const email = parsed.data;
    const success = await sendEmail(
        email,
        "CrateHost.in SMTP Test",
        `
        <div style="font-family: sans-serif; padding: 20px; background: #0f1419; color: #fff; border-radius: 10px;">
            <h1 style="color: var(--brand-primary);">SMTP Test Successful</h1>
            <p>This is a test email from your CrateHost.in Control Panel.</p>
            <p>If you received this, your email configuration is working correctly.</p>
            <hr style="border: 1px solid #333;">
            <p style="font-size: 12px; color: #888;">Sent from CrateHost.in Panel</p>
        </div>
        `
    );

    if (success) {
        return NextResponse.json({ message: "Test email sent successfully" });
    } else {
        return NextResponse.json({ error: "Failed to send email. Check server logs." }, { status: 500 });
    }
}
