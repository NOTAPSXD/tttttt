import { activeServer } from "@/lib/removal-policy";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { connectDB, Server } from "@/lib/db";
import { publicStats } from "@/lib/public-stats";
import { getAdapterForServer } from "@/lib/providers";
import { isAdmin } from "@/lib/permissions";
import { providerStateFromRaw } from "@/lib/status";

export const dynamic = "force-dynamic";

async function buildPayload(server: any) {
    const adapter = getAdapterForServer(server);

    if (server.providerType === "manual") {
        // Manual host: synthesize a legacy-shaped payload the control panel
        // can render; live stats come from the health probe.
        let state: any = null;
        try {
            const s = await adapter.getState(server.providerServerId);
            if (s) {
                state = {
                    status: s.status,
                    running: s.running,
                    cpu: s.cpuPct == null ? null : `${s.cpuPct} %`,
                    cpuPct: s.cpuPct,
                    cpuAvailable: s.cpuAvailable,
                    memory: s.memUsedMb == null && s.memPct == null
                        ? null
                        : s.memUsedMb != null
                          ? `${s.memUsedMb} MB`
                          : `${s.memPct} %`,
                    memUsedMb: s.memUsedMb,
                    memPct: s.memPct ?? null,
                    memAvailable: s.memAvailable,
                    trafficAvailable: s.trafficAvailable ?? false,
                    network: { primary: { traffic: s.traffic } },
                };
            }
        } catch {
            state = null;
        }
        return {
            name: server.name,
            hostname: server.hostname || null,
            memory: server.ram || null,
            cpu: server.cpu || null,
            state,
            network: { primary: { ipv4: server.ip ? [{ address: server.ip }] : [], limit: null } },
        };
    }

    const raw = await adapter.getUpstream(server.providerServerId);
    if (raw) return publicStats(raw);

    // Provider unreachable but we still have a cached record.
    const cached = providerStateFromRaw(null);
    return {
        name: server.name,
        hostname: server.hostname || null,
        memory: server.ram || null,
        cpu: server.cpu || null,
        state: cached,
        network: { primary: { ipv4: server.ip ? [{ address: server.ip }] : [], limit: null } },
    };
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const session = await getServerSession(authOptions);
    if (!session) return new Response("Unauthorized", { status: 401 });

    await connectDB();

    const admin = isAdmin(String(session.user.role));
    const query = admin ? { _id: id } : { _id: id, ownerId: session.user.id };

    const server: any = await Server.findOne({...query,...activeServer});
    if (!server) return new Response("Not Found", { status: 404 });

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
        async start(controller) {
            const send = (data: any) => {
                try {
                    controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
                } catch {
                    /* controller closed */
                }
            };

            let timer: ReturnType<typeof setTimeout>;
            let stopped=false;
            const stop=()=>{
                stopped=true;
                clearTimeout(timer);
                try { controller.close(); } catch { /* already closed */ }
            };
            req.signal.addEventListener('abort',stop,{once:true});
            const poll=async()=>{
                if (stopped || req.signal.aborted) return;
                try {
                    const current=await Server.findOne({...query,...activeServer});
                    if(!current) return stop();
                    const payload=await buildPayload(current);
                    if(!await Server.exists({...query,...activeServer})) return stop();
                    if(!stopped) send({...payload});
                } catch {return stop();}
                if(!stopped) timer=setTimeout(poll,3000);
            };
            await poll();
        },
    });

    return new Response(stream, {
        headers: {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache, no-transform",
            Connection: "keep-alive",
        },
    });
}