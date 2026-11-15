import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { fetchClientDashboardData } from "@/lib/client-data";
import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
    const session = await getServerSession(authOptions);

    if (!session?.user?.id) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const forceFresh = req.nextUrl.searchParams.get("fresh") === "true";

    try {
        const data = await fetchClientDashboardData(session.user.id, { forceFresh });

        if (!data) {
            return NextResponse.json({ error: "Dashboard data unavailable" }, { status: 500 });
        }

        return NextResponse.json(data, {
            headers: {
                "Cache-Control": "private, max-age=10, stale-while-revalidate=20",
            },
        });
    } catch (e) {
        console.error("API Error", e);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}