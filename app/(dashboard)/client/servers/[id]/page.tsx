import { getServerSession } from "next-auth";
import { redirect, notFound } from "next/navigation";
import { isValidObjectId } from "mongoose";
import { authOptions } from "@/lib/auth";
import { getCapabilities, type ProviderType } from "@/lib/providers";
import { fetchClientServer } from "@/lib/client-data";
import ServerDetailContent from "@/app/components/client/ServerDetailContent";

export default async function ClientServerDetailPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const session = await getServerSession(authOptions);

    if (!session) redirect("/login");

    if (!isValidObjectId(id)) notFound();

    const data = await fetchClientServer(id, session.user.id);
    if (!data) notFound();

    const caps = await getCapabilities(data.providerType as ProviderType);
    return <ServerDetailContent serverId={id} initial={data.initial} capabilities={{
        vnc: caps.vnc, resetPassword: caps.resetPassword, rebuild: caps.rebuild, backups: caps.backups,
    }} />;
}