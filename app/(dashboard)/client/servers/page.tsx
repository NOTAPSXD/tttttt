import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { fetchClientDashboardData } from "@/lib/client-data";
import ServerListContent from "@/app/components/client/ServerListContent";

export default async function ClientServersPage() {
    const session = await getServerSession(authOptions);

    if (!session) redirect("/login");

    const data = await fetchClientDashboardData(session.user.id);

    if (!data) {
        return (
            <div className="py-24 text-center">
                <h1 className="text-xl font-semibold tracking-tight text-foreground">Could not load servers</h1>
                <p className="mt-2 text-sm text-muted-foreground">Something went wrong. Try again shortly.</p>
            </div>
        );
    }

    return <ServerListContent initial={data} />;
}
