import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { fetchClientDashboardData } from "@/lib/client-data";
import DashboardContent from "@/app/components/client/DashboardContent";
import { AlertCircle, RefreshCw } from "lucide-react";

export default async function ClientDashboardPage() {
    const session = await getServerSession(authOptions);

    if (!session) redirect("/login");

    const data = await fetchClientDashboardData(session.user.id);

    if (!data) {
        return (
            <div className="flex flex-col items-center justify-center gap-4 px-4 py-20 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-full border border-status-stopped/25 bg-status-stopped-bg text-status-stopped">
                    <AlertCircle className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="max-w-md space-y-1">
                    <h1 className="text-lg font-semibold tracking-tight text-foreground">
                        Dashboard unavailable
                    </h1>
                    <p className="text-[13px] text-muted-foreground">
                        We were unable to communicate with the cloud management backend. Please verify your connection or try again.
                    </p>
                </div>
                <a
                    href="/client"
                    className="inline-flex h-9 items-center gap-2 rounded-sm bg-primary px-4 text-[13px] font-medium text-primary-foreground transition-colors duration-150 hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Retry now
                </a>
            </div>
        );
    }

    return <DashboardContent initial={data} />;
}
