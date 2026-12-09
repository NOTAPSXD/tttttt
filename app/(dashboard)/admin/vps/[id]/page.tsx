import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { connectDB, Server } from "@/lib/db";
import { isValidObjectId } from "mongoose";
import { getAdapterForServer } from "@/lib/providers";
import { isAdmin } from "@/lib/permissions";
import { redirect, notFound } from "next/navigation";
import ServerControl from "@/app/components/ServerControl";
import { Shield, ChevronLeft } from "lucide-react";
import Link from "next/link";

export default async function AdminVPSDetailPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const session = await getServerSession(authOptions);

    if (!session) redirect("/login");
    if (!isAdmin(String(session.user.role))) redirect("/client");

    let server: any = null;
    try {
        await connectDB();

        let serverDoc = null;

        // Try by MongoDB ObjectId first, then by provider server id.
        if (isValidObjectId(id)) {
            serverDoc = await Server.findById(id).populate("ownerId").lean();
        }
        if (!serverDoc) {
            serverDoc = await Server.findOne({ providerServerId: id }).populate("ownerId").lean();
        }

        if (serverDoc) {
            const owner = serverDoc.ownerId as any;
            server = {
                ...serverDoc,
                id: String(serverDoc._id),
                userEmail: owner?.email || (serverDoc.ownerEmail as string) || "System / Unassigned",
            };
        } else {
            // Not mapped (yet): can still manage it with its provider id.
            server = {
                providerServerId: id,
                providerType: "virtfusion",
                id,
                name: "Unassigned Asset",
                userEmail: "System / Unassigned",
            };
        }
    } catch (e) {
        console.error(e);
        return <div className="p-10 text-red-500 font-bold bg-red-500/10 rounded-[6px] border border-red-500/20">Database Synchronization Error</div>;
    }

    if (!server) notFound();

    // Initial provider payload (legacy raw shape where available).
    let vfDetails: any = null;
    try {
        const adapter = getAdapterForServer(server);
        vfDetails = await adapter.getUpstream(server.providerServerId);
        if (!vfDetails && server.providerType === "manual") {
            vfDetails = {
                name: server.name,
                hostname: server.hostname || null,
                memory: server.ram || null,
                cpu: server.cpu || null,
                network: { primary: { ipv4: server.ip ? [{ address: server.ip }] : [] } },
            };
        }
    } catch (e) {
        console.error("Provider detail fetch failed", e);
    }

    if (!vfDetails) {
        return (
            <div className="p-20 text-center space-y-6">
                <div className="w-20 h-20 bg-red-500/10 border border-red-500/20 rounded-[6px] flex items-center justify-center mx-auto text-red-500">
                    <Shield className="w-10 h-10" />
                </div>
                <h1 className="text-4xl font-semibold text-white tracking-tighter uppercase">Infrastructure Error</h1>
                <p className="text-zinc-500 max-w-md mx-auto font-medium">Could not establish a secure connection to the virtualization API for server asset <b>{server.providerServerId}</b>.</p>
                <Link href="/admin" className="inline-flex items-center gap-2 px-8 py-3 bg-[var(--brand-primary)] text-white rounded-[6px] font-semibold text-xs uppercase tracking-widest hover:scale-105 transition-all">
                    <ChevronLeft className="w-4 h-4" /> Return to Command Center
                </Link>
            </div>
        );
    }

    const initialData = { ...vfDetails, name: server.name };

    return (
        <div className="space-y-10">
            {/* Admin Header Overlay */}
            <div className="flex items-center justify-between p-6 bg-amber-500/10 border border-amber-500/20 rounded-[6px] ">
                <div className="flex items-center gap-6">
                    <div className="w-12 h-12 bg-amber-500 rounded-[6px] flex items-center justify-center text-black ">
                        <Shield className="w-6 h-6" />
                    </div>
                    <div>
                        <h2 className="text-sm font-semibold text-amber-500 uppercase tracking-widest">Administrative Control Active</h2>
                        <p className="text-[10px] text-amber-500/60 font-semibold uppercase tracking-widest mt-1">Managing asset for: {server.userEmail || "Unassigned"}</p>
                    </div>
                </div>
                <Link href="/admin" className="px-6 py-2 bg-[var(--bg-surface)] border border-amber-500/30 text-amber-500 rounded-[6px] text-[10px] font-semibold uppercase tracking-widest hover:bg-amber-500 hover:text-black transition-all">
                    Exit Admin View
                </Link>
            </div>

            <ServerControl initialVfData={initialData} serverId={server.id} />
        </div>
    );
}