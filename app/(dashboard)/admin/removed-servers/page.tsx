import { getServerSession } from "next-auth";
import { notFound } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { isAdmin } from "@/lib/permissions";
import OrphanedServers from "@/app/components/OrphanedServers";

export default async function RemovedPage() {
    const session = await getServerSession(authOptions);
    if (!session || !isAdmin(session.user.role)) notFound();
    return <OrphanedServers />;
}
