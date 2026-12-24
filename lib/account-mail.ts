import { randomBytes, createHash } from "node:crypto";
import { PasswordResetToken } from "./db";
import { sendEmail, htmlText } from "./email";

export function panelOrigin(value = process.env.NEXTAUTH_URL || process.env.APP_URL) {
    try {
        const url = new URL(value || "");
        if (url.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(url.hostname)) return null;
        return url.origin;
    } catch {
        return null;
    }
}

export async function accountMail(
    user: { id: string; email: string; name: string },
    setup: boolean,
    actor: string,
    recovery = false,
) {
    const origin = panelOrigin();
    if (!origin) return false;
    const token = randomBytes(32).toString("hex");
    const digest = createHash("sha256").update(token).digest("hex");
    const link = origin + (setup ? "/reset-password?token=" + token : "/login");
    const label = recovery ? "Reset your password" : setup ? "Set your password" : "Sign in";
    const note = setup
        ? "This link works once and expires in one hour. If it expires, use Forgot password on the sign-in page."
        : "Use the password provided by your administrator or choose Forgot password on the sign-in page.";
    if (setup) {
        await PasswordResetToken.updateMany({ userId: user.id, used: false }, { $set: { used: true } });
        await PasswordResetToken.updateOne(
            { _id: user.id },
            {
                $set: {
                    userId: user.id,
                    token: digest,
                    used: false,
                    expiresAt: new Date(Date.now() + 3600000),
                },
            },
            { upsert: true },
        );
    }
    const sent = await sendEmail(
        user.email,
        "CrateHost · " + label,
        '<div style="max-width:520px;margin:auto;font:16px/1.55 Arial;color:#18212d;padding:28px">' +
            "<b>CrateHost</b><h2>" +
            label +
            "</h2><p>" +
            (recovery ? "We received a password reset request for " : "Your account is ready for ") +
            htmlText(user.email) +
            '.</p><p><a style="display:inline-block;padding:12px 20px;color:white;background:#1459ce;border-radius:6px" href="' +
            link +
            '">' +
            label +
            "</a></p><p>" +
            note +
            "</p>" +
            (setup ? '<p><a href="' + origin + '/forgot-password">Request a fresh link</a></p>' : "") +
            "<p>If you did not expect this email, contact support.</p></div>",
        actor,
        label + "\n" + link + "\n" + note,
        true,
    );
    if (!sent && setup) await PasswordResetToken.deleteOne({ token: digest });
    return sent;
}
