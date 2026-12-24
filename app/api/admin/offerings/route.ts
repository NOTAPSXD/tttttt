import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { connectDB, ComputeOffering } from "@/lib/db";
import { isAdmin } from "@/lib/permissions";
import { logAudit } from "@/lib/audit";
import { parseBody, z } from "@/lib/validation";

const createOfferingSchema = z.object({
    name: z.string().trim().min(1).max(100),
    description: z.string().trim().max(500).optional(),
    vcpu: z.number().int().min(1).max(256),
    ramMb: z.number().int().min(128).max(1048576),
    diskGb: z.number().int().min(1).max(100000),
    bandwidthGb: z.number().min(0).max(1000000).default(1000),
    priceMonthly: z.number().min(0).max(100000),
    providerType: z.enum(["provider_a", "provider_b", "provider_c", "manual", "virtfusion", "virtualizor"]).default("provider_a"),
    active: z.boolean().default(true),
});

export async function GET() {
    const session = await getServerSession(authOptions);
    if (!session || !isAdmin(String(session.user.role))) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectDB();
    const offerings = await ComputeOffering.find({})
        .sort({ priceMonthly: 1, createdAt: -1 })
        .lean();

    return NextResponse.json(
        offerings.map((o: any) => ({
            id: String(o._id),
            name: o.name,
            description: o.description || "",
            vcpu: o.vcpu,
            ramMb: o.ramMb,
            diskGb: o.diskGb,
            bandwidthGb: o.bandwidthGb,
            priceMonthly: o.priceMonthly,
            providerType: o.providerType,
            active: !!o.active,
            createdAt: o.createdAt,
        }))
    );
}

export async function POST(req: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session || !isAdmin(String(session.user.role))) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const parsed = await parseBody(req, createOfferingSchema);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

    await connectDB();
    const doc = await ComputeOffering.create(parsed.data);

    await logAudit(
        { id: session.user.id, role: String(session.user.role), email: session.user.email ?? undefined },
        "OFFERING_CREATE",
        { id: String(doc._id), type: "compute_offering", name: doc.name },
        undefined,
        parsed.data
    );

    return NextResponse.json(
        {
            id: String(doc._id),
            name: doc.name,
            description: doc.description || "",
            vcpu: doc.vcpu,
            ramMb: doc.ramMb,
            diskGb: doc.diskGb,
            bandwidthGb: doc.bandwidthGb,
            priceMonthly: doc.priceMonthly,
            providerType: doc.providerType,
            active: doc.active,
            createdAt: doc.createdAt,
        },
        { status: 201 }
    );
}

export async function DELETE(req: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session || !isAdmin(String(session.user.role))) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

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
    const deleted = await ComputeOffering.findByIdAndDelete(id).lean();
    if (!deleted) return NextResponse.json({ error: "Offering not found" }, { status: 404 });

    await logAudit(
        { id: session.user.id, role: String(session.user.role), email: session.user.email ?? undefined },
        "OFFERING_DELETE",
        { id, type: "compute_offering", name: (deleted as any).name }
    );

    return NextResponse.json({ ok: true });
}
