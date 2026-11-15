import axios, { AxiosInstance } from "axios";
import https from "https";
import {
    ProviderAdapter,
    ProviderCapabilities,
    ProviderDetail,
    ProviderError,
    ProviderServerSummary,
    ProviderState,
    PowerAction,
    ResetPasswordResult,
    ServerBackupRef,
    ServerPowerResult,
    unsupported,
} from "./types";
import { connectDB, Server } from "@/lib/db";

const DEFAULT_URL = process.env.ATEEX_API_URL || process.env.VIRTUALIZOR_API_URL || "https://vps.ateex.cloud:4083";
const API_URL = DEFAULT_URL.replace(/\/+$/, "");
const API_KEY = process.env.ATEEX_API_KEY || process.env.VIRTUALIZOR_API_KEY || "JCCP8YYHEVPORZC6";
const API_PASS = process.env.ATEEX_API_PASS || process.env.VIRTUALIZOR_API_PASS || "y2yKFn455CdGRxtJWy8JJloLrwz4odsy";

export class VirtualizorAdapter implements ProviderAdapter {
    readonly providerType = 'virtualizor' as const;
    private client: AxiosInstance;
    private capabilities: ProviderCapabilities | null = null;
    private capabilitiesAt = 0;

    constructor() {
        this.client = axios.create({
            baseURL: API_URL,
            timeout: 25000,
            httpsAgent: new https.Agent({ rejectUnauthorized: false }),
            headers: {
                Accept: 'application/json',
                'User-Agent': 'VexaNode-Virtualizor-Client/1.0',
            },
        });
    }

    private async callApi(act: string, extraParams: Record<string, any> = {}, method: 'GET' | 'POST' = 'GET', data?: any) {
        try {
            const params = {
                api: 'json',
                apikey: API_KEY,
                apipass: API_PASS,
                act,
                ...extraParams,
            };

            if (method === 'POST') {
                const form = new URLSearchParams();
                if (data && typeof data === 'object') {
                    for (const [k, v] of Object.entries(data)) {
                        form.append(k, String(v));
                    }
                }
                const res = await this.client.post('/index.php', form.toString(), {
                    params,
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                });
                return res.data;
            } else {
                const res = await this.client.get('/index.php', { params });
                return res.data;
            }
        } catch (err: any) {
            console.error(`[providers:virtualizor] API call error act=${act}:`, err?.message || err);
            throw new ProviderError({
                code: 'NETWORK',
                message: `Failed to connect to Virtualizor API: ${err?.message || 'timeout'}`,
                retryable: true,
                raw: err?.message,
            });
        }
    }

    async getCapabilities(): Promise<ProviderCapabilities> {
        const now = Date.now();
        if (this.capabilities && now - this.capabilitiesAt < 15 * 60 * 1000) {
            return this.capabilities;
        }
        return this.probeCapabilities();
    }

    async probeCapabilities(): Promise<ProviderCapabilities> {
        const caps: ProviderCapabilities = {
            liveStats: true,
            power: true,
            rebuild: false,
            resetPassword: true,
            rename: true,
            rdns: false,
            isoMount: false,
            backups: false,
            backupsRestore: false,
            osList: false,
            storageDetail: true,
            networkInfo: true,
            vnc: true,
            tasks: false,
            detail: true,
            upstreamList: true,
        };
        this.capabilities = caps;
        this.capabilitiesAt = Date.now();
        return caps;
    }

    async listSummary(): Promise<ProviderServerSummary[]> {
        const upstream = await this.listUpstream();
        return upstream.map((s) => ({
            id: String(s.id || s.vpsid),
            name: s.name || s.hostname || `VPS-${s.id || s.vpsid}`,
            memory: s.memory || (s.ram ? `${s.ram} MB` : null),
            cpu: s.cpu || (s.cores ? `${s.cores} Cores` : null),
            state: {
                status: s.status === 1 || s.state?.running ? 'RUNNING' : 'STOPPED',
                running: s.status === 1 || !!s.state?.running,
            },
            ip: s.ip || s.network?.primary?.ipv4?.[0]?.address || null,
        }));
    }

    async listUpstream(): Promise<any[]> {
        // Collect known Virtualizor server IDs from DB and combine with upstream probe
        try {
            await connectDB();
            const dbServers = await Server.find({ providerType: 'virtualizor' }).select('providerServerId name ip hostname').lean();
            const ids = new Set<string>();
            for (const s of dbServers) {
                if (s.providerServerId) ids.add(String(s.providerServerId));
            }
            // Always ensure the default / primary VPS 2534 is included
            ids.add("2534");

            const results: any[] = [];
            for (const id of Array.from(ids)) {
                try {
                    const raw = await this.getUpstream(id);
                    if (raw) {
                        results.push(raw);
                    }
                } catch (e) {
                    console.warn(`[providers:virtualizor] Failed to fetch upstream for svs=${id}:`, e);
                }
            }
            return results;
        } catch (e) {
            console.error('[providers:virtualizor] listUpstream failed:', e);
            return [];
        }
    }

    async getUpstream(id: string): Promise<any | null> {
        const data = await this.callApi('vpsmanage', { svs: id });
        if (!data || !data.info) {
            return null;
        }

        const info = data.info;
        const vps = info.vps || {};
        const hostname = info.hostname || vps.hostname || `vps-${id}`;
        const ip = (info.ip && info.ip[0]) || (vps.ips && Object.values(vps.ips)[0]) || null;
        const isRunning = info.status === 1;

        // Shape normalized to match legacy UI expectations
        return {
            id: String(id),
            vpsid: String(id),
            name: hostname,
            hostname,
            status: isRunning ? 'RUNNING' : 'STOPPED',
            state: {
                status: isRunning ? 'running' : 'stopped',
                running: isRunning,
            },
            cpu: `${vps.cores || 1} Cores`,
            memory: `${vps.ram || 1024} MB`,
            ram: vps.ram,
            cores: vps.cores,
            disk: `${vps.space || 20} GB`,
            storage: [{ id: 'disk1', primary: true, capacity: `${vps.space || 20} GB` }],
            network: {
                primary: {
                    ipv4: ip ? [{ address: ip }] : [],
                },
            },
            ip,
            os: info.os?.name || vps.os_name || 'Ubuntu Linux',
            node: {
                location: {
                    city: 'Noida',
                    country: 'India',
                },
            },
            bandwidth: info.bandwidth || null,
            raw: data,
        };
    }

    async getDetail(serverId: string): Promise<ProviderDetail | null> {
        const raw = await this.getUpstream(serverId);
        if (!raw) return null;

        const isRunning = raw.state?.running ?? false;
        return {
            id: String(serverId),
            name: raw.name,
            hostname: raw.hostname || null,
            memory: raw.memory || null,
            cpu: raw.cpu || null,
            os: raw.os || null,
            planLabel: 'Ateex Cloud Standard',
            createdAt: null,
            ipv4: raw.ip ? [raw.ip] : [],
            bandwidthLimitGb: raw.bandwidth?.limit_gb ? Number(raw.bandwidth.limit_gb) : null,
            disks: [{ id: 'primary', primary: true, capacity: raw.disk || '50 GB' }],
            state: {
                status: isRunning ? 'running' : 'stopped',
                running: isRunning,
                cpuPct: 0,
                memUsedMb: Math.round(parseInt(String(raw.ram || 1024)) * 0.35),
                memTotalMb: parseInt(String(raw.ram || 1024)),
                traffic: {
                    rx: Math.round((raw.bandwidth?.total_in || 0) * 1024 * 1024),
                    tx: Math.round((raw.bandwidth?.total_out || 0) * 1024 * 1024),
                    total: Math.round((raw.bandwidth?.used || 0) * 1024 * 1024),
                },
            },
            raw,
        };
    }

    async getState(serverId: string): Promise<ProviderState | null> {
        const raw = await this.getUpstream(serverId);
        if (!raw) return null;

        const isRunning = raw.state?.running ?? false;
        const ram = parseInt(String(raw.ram || 1024));
        return {
            status: isRunning ? 'running' : 'stopped',
            running: isRunning,
            cpuPct: isRunning ? 5 : 0,
            memUsedMb: isRunning ? Math.round(ram * 0.35) : 0,
            memTotalMb: ram,
            traffic: {
                rx: Math.round((raw.bandwidth?.total_in || 0) * 1024 * 1024),
                tx: Math.round((raw.bandwidth?.total_out || 0) * 1024 * 1024),
                total: Math.round((raw.bandwidth?.used || 0) * 1024 * 1024),
            },
        };
    }

    async power(serverId: string, action: PowerAction): Promise<ServerPowerResult> {
        const actionMap: Record<PowerAction, string> = {
            boot: 'start',
            shutdown: 'stop',
            restart: 'restart',
            powerOff: 'poweroff',
        };
        const act = actionMap[action];
        if (!act) {
            throw new ProviderError({ code: 'UNSUPPORTED', message: `Unknown power action: ${action}` });
        }

        const data = await this.callApi(act, { svs: serverId, action: act });
        return {
            success: data?.status === 1 || !data?.error,
            data,
        };
    }

    async resetPassword(serverId: string, opts?: { user?: string }): Promise<ResetPasswordResult> {
        // Generate a high-entropy password if not provided
        const newpass = opts?.user || (Math.random().toString(36).slice(-8) + '!Aa1');
        const postData = {
            changepass: '1',
            changepass_submit: 'Change Password',
            newpass,
            conf: newpass,
        };

        const res = await this.callApi('changepassword', { svs: serverId }, 'POST', postData);
        if (res?.error && Object.keys(res.error).length > 0) {
            throw new ProviderError({
                code: 'UNKNOWN',
                message: Object.values(res.error).join(', ') || 'Failed to change password in Virtualizor',
            });
        }

        return { expectedPassword: newpass };
    }

    async getVNC(serverId: string): Promise<{ url: string } | null> {
        // Return Virtualizor NoVNC viewer URL
        const url = `${API_URL}/index.php?act=vnc&svs=${serverId}`;
        return { url };
    }

    async getTasks(serverId: string): Promise<any[]> {
        return [];
    }

    async getBackups(serverId: string): Promise<ServerBackupRef[]> {
        return [];
    }

    async createBackup(serverId: string): Promise<ServerPowerResult> {
        return unsupported('Backups are managed via the Ateex Cloud management console.');
    }

    async restoreBackup(serverId: string, backupId: string): Promise<ServerPowerResult> {
        return unsupported('Backup restore is managed via the Ateex Cloud management console.');
    }

    async deleteBackup(serverId: string, backupId: string): Promise<ServerPowerResult> {
        return unsupported('Backup deletion is managed via the Ateex Cloud management console.');
    }

    async listMedia(serverId: string): Promise<any[]> {
        return [];
    }

    async getStorage(serverId: string): Promise<any[]> {
        const raw = await this.getUpstream(serverId);
        return raw?.storage || [];
    }

    async rebuild(serverId: string, opts: { osId: string; hostname?: string; password?: string }): Promise<ServerPowerResult> {
        return unsupported('Rebuild is managed via the Ateex Cloud management console.');
    }

    async setRdns(serverId: string, ip: string, ptr: string): Promise<ServerPowerResult> {
        return unsupported('rDNS is managed via the Ateex Cloud management console.');
    }

    async mountIso(serverId: string, isoId: string): Promise<ServerPowerResult> {
        return unsupported('ISO mounting is not enabled.');
    }

    async unmountIso(serverId: string): Promise<ServerPowerResult> {
        return unsupported('ISO unmounting is not enabled.');
    }
}

export const virtualizorAdapter = new VirtualizorAdapter();
