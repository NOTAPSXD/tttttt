import crypto from "crypto";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { connectDB, SshKey } from "@/lib/db";
import { logAudit } from "@/lib/audit";
import { rateLimit } from "@/lib/rate-limit";
import { parseBody, z } from "@/lib/validation";

const VALID_KEY_TYPES = [
    "ssh-rsa",
    "ssh-ed25519",
    "ecdsa-sha2-nistp256",
    "ecdsa-sha2-nistp384",
    "ecdsa-sha2-nistp521",
] as const;

const createSshKeySchema = z.object({
    name: z.string().trim().min(1, { error: "Name is required" }).max(80),
    publicKey: z.string().trim().min(20, { error: "Invalid SSH public key" }).max(16384),
});

function computeSshFingerprint(publicKey: string): { ok: true; fingerprint: string; normalizedKey: string } | { ok: false; error: string } {
    const parts = publicKey.trim().split(/\s+/);
    if (parts.length < 2) {
        return { ok: false, error: "SSH key must include key type and base64 payload." };
    }
    const [keyType, keyData] = parts;
    if (!VALID_KEY_TYPES.includes(keyType as any)) {
        return { ok: false, error: "Unsupported key type. Allowed: ssh-rsa, ssh-ed25519, ecdsa-sha2-nistp256/384/521." };
    }
    let decoded: Buffer;
    try {
        decoded = Buffer.from(keyData, "base64");
        if (decoded.length < 16 || decoded.toString("base64").replace(/=+$/, "") !== keyData.replace(/=+$/, "")) {
            return { ok: false, error: "Invalid base64 SSH key payload." };
        }
    } catch {
        return { ok: false, error: "Invalid base64 SSH key payload." };
    }
    const hash = crypto.createHash("sha256").update(decoded).digest("base64").replace(/=+$/, "");
    return {
        ok: true,
        fingerprint: `SHA256:${hash}`,
        normalizedKey: parts.slice(0, 3).join(" "),
    };
}

export async function GET() {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await connectDB();
    const keys = await SshKey.find({ userId: session.user.id })
        .select("name publicKey fingerprint createdAt")
        .sort({ createdAt: -1 })
        .lean();

    return NextResponse.json(
        keys.map((k: any) => ({
            id: String(k._id),
            name: k.name,
            publicKey: k.publicKey,
            fingerprint: k.fingerprint,
            createdAt: k.createdAt,
        }))
    );
}

export async function POST(req: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const rl = await rateLimit(`sshkey:${session.user.id}`, 20, 60_000);
    if (!rl.success) return NextResponse.json({ error: "Too many requests" }, { status: 429 });

    const parsed = await parseBody(req, createSshKeySchema);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

    const fp = computeSshFingerprint(parsed.data.publicKey);
    if (!fp.ok) return NextResponse.json({ error: fp.error }, { status: 400 });

    await connectDB();
    try {
        const doc = await SshKey.create({
            userId: session.user.id,
            name: parsed.data.name,
            publicKey: fp.normalizedKey,
            fingerprint: fp.fingerprint,
        });

        await logAudit(
            { id: session.user.id, role: String(session.user.role), email: session.user.email ?? undefined },
            "SSH_KEY_CREATE",
            { id: String(doc._id), type: "ssh_key", name: doc.name },
            undefined,
            { fingerprint: doc.fingerprint }
        );

        return NextResponse.json(
            {
                id: String(doc._id),
                name: doc.name,
                publicKey: doc.publicKey,
                fingerprint: doc.fingerprint,
                createdAt: doc.createdAt,
            },
            { status: 201 }
        );
    } catch (e: any) {
        if (e?.code === 11000) {
            return NextResponse.json({ error: "This SSH key already exists in your account." }, { status: 409 });
        }
        console.error("SshKey POST error:", e);
        return NextResponse.json({ error: "Failed to save SSH key" }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    let id = req.nextUrl.searchParams.get("id") || "";
    if (!id) {
        try {
            const body = await req.json();
            id = String(body?.id || "");
        } catch {
            // ignore
        }
    }
    if (!mongoose.isValidObjectId(id)) {
        return NextResponse.json({ error: "Valid id is required" }, { status: 400 });
    }

    await connectDB();
    const deleted = await SshKey.findOneAndDelete({ _id: id, userId: session.user.id }).lean();
    if (!deleted) return NextResponse.json({ error: "SSH key not found" }, { status: 404 });

    await logAudit(
        { id: session.user.id, role: String(session.user.role), email: session.user.email ?? undefined },
        "SSH_KEY_DELETE",
        { id, type: "ssh_key", name: (deleted as any).name }
    );

    return NextResponse.json({ ok: true });
}
