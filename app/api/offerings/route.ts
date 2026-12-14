import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { connectDB, ComputeOffering } from "@/lib/db";

export async function GET() {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    await connectDB();
    const offerings = await ComputeOffering.find({ active: true })
        .select("name description vcpu ramMb diskGb bandwidthGb priceMonthly providerType")
        .sort({ priceMonthly: 1, vcpu: 1 })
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
        }))
    );
}
