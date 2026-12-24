import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { connectDB, Server } from "@/lib/db";
import { isValidObjectId } from "mongoose";
import { getAdapterForServer } from "@/lib/providers";
import { isAdmin } from "@/lib/permissions";
import { redirect, notFound } from "next/navigation";
import ServerControl from "@/app/components/ServerControl";
import { resolveAndPersistServerLocation } from "@/lib/location";
import { Shield, ChevronLeft } from "lucide-react";
import Link from "next/link";
import { StatusBadge } from "@/app/components/ui/badge";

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
            serverDoc = await Server.findById(id).populate("ownerId","name email role status suspended").lean();
        }
        if (!serverDoc) {
            serverDoc = await Server.findOne({ providerServerId: id }).populate("ownerId","name email role status suspended").lean();
        }

        if (serverDoc?.providerDeletedAt || serverDoc?.missingSince) return <p>Server unavailable. Review Removed Servers.</p>;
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
                providerType: "provider_a",
                id,
                name: "Unassigned Asset",
                userEmail: "System / Unassigned",
            };
        }
    } catch (e) {
        console.error(e);
        return (
            <div className="max-w-3xl mx-auto my-8 p-5 rounded-md bg-status-stopped-bg border border-status-stopped/30 text-status-stopped text-sm font-medium">
                Database Synchronization Error
            </div>
        );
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
            <div className="max-w-xl mx-auto py-16 px-4 text-center space-y-5">
                <div className="w-14 h-14 bg-status-stopped-bg border border-status-stopped/25 rounded-full flex items-center justify-center mx-auto text-status-stopped">
                    <Shield className="w-6 h-6" />
                </div>
                <div className="space-y-2">
                    <h1 className="text-xl font-semibold text-foreground tracking-tight">
                        Infrastructure Error
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        Could not establish a connection to the virtualization API for server asset{" "}
                        <span className="font-mono font-semibold text-foreground">{server.providerServerId}</span>.
                    </p>
                </div>
                <Link
                    href="/admin"
                    className="inline-flex items-center gap-2 h-9 px-4 bg-primary text-primary-foreground rounded-sm font-medium text-xs hover:bg-primary-hover transition-colors"
                >
                    <ChevronLeft className="w-4 h-4" />
                    Return to Command Center
                </Link>
            </div>
        );
    }

    const initialData = { ...vfDetails, name: server.name };
    // Resolve the datacenter from the provider payload, the stored record, or
    // an IP lookup, and persist it so it is available everywhere else.
    const initialLocation = await resolveAndPersistServerLocation(server, vfDetails);

    return (
        <div className="space-y-4">
            {/* Admin Context Banner */}
            <div className="max-w-[1400px] mx-auto px-4 lg:px-6 pt-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-surface border border-border rounded-md">
                    <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-sm bg-status-pending-bg border border-status-pending/25 flex items-center justify-center text-status-pending shrink-0">
                            <Shield className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2">
                                <span className="text-xs font-semibold text-foreground">
                                    Administrative Control Active
                                </span>
                                <StatusBadge label="Admin Override" tone="pending" />
                            </div>
                            <p className="text-xs text-muted-foreground truncate mt-0.5">
                                Managing asset for:{" "}
                                <span className="font-mono text-foreground">{server.userEmail || "Unassigned"}</span>
                            </p>
                        </div>
                    </div>
                    <Link
                        href="/admin"
                        className="inline-flex items-center justify-center gap-1.5 h-8 px-3 bg-surface-sunken border border-border-strong text-foreground rounded-sm text-xs font-medium hover:bg-surface-hover transition-colors shrink-0"
                    >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        Exit Admin View
                    </Link>
                </div>
            </div>

            <ServerControl initialVfData={initialData} serverId={server.id} initialLocation={initialLocation} />
        </div>
    );
}
