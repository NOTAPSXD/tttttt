import { NextResponse } from "next/server";
import { connectDB, User } from "@/lib/db";
import { accountMail } from "@/lib/account-mail";
import { parseBody, forgotPasswordSchema } from "@/lib/validation";
import { rateLimit } from "@/lib/rate-limit";

export async function POST(req: Request) {
    const startTime = Date.now();
    const parsed = await parseBody(req, forgotPasswordSchema);
    if (!parsed.ok) {
        return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    try {
        await connectDB();

        // Limit password-reset requests per email address (3 per 10 minutes).
        const rl = await rateLimit(`forgot_${parsed.data.email}`, 3, 600000);
        if (!rl.success) {
            return NextResponse.json(
                { error: "Too many reset requests. Please wait before trying again." },
                { status: 429 }
            );
        }

        const user = await User.findOne({ emailLower: parsed.data.email });
        if (user && !user.suspended && user.status !== 'suspended') {
            try {
                await accountMail({id:String(user._id),name:user.name,email:user.email},true,'SYSTEM',true);
            } catch (mailErr) {
                console.error('Unable to send recovery email:', mailErr instanceof Error ? mailErr.message : mailErr);
            }
        }

        // Ensure normalized response timing
        const elapsed = Date.now() - startTime;
        const targetDelay = 250;
        if (elapsed < targetDelay) {
            await new Promise((r) => setTimeout(r, targetDelay - elapsed));
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Forgot password error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}
