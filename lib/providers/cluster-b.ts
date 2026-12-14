import axios, { AxiosInstance } from "axios";
import https from "https";
import { randomBytes } from "crypto";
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

/**
 * Upstream cluster B adapter (secondary virtualization API).
 * Credentials come from the environment (VISIHOST_* / legacy / VM2_* names supported).
 */
const DEFAULT_URL =
    process.env.VISIHOST_API_URL ||
    process.env.VIRTUALIZOR_API_URL ||
    process.env.ATEEX_API_URL ||
    process.env.VM2_API_URL ||
    "";
const API_URL = DEFAULT_URL.replace(/\/+$/, "");
const API_KEY =
    process.env.VISIHOST_API_KEY ||
    process.env.VIRTUALIZOR_API_KEY ||
    process.env.ATEEX_API_KEY ||
    process.env.VM2_API_KEY ||
    "";
const API_PASS =
    process.env.VISIHOST_API_PASS ||
    process.env.VIRTUALIZOR_API_PASS ||
    process.env.ATEEX_API_PASS ||
    process.env.VM2_API_PASS ||
    "";

/** 20-char password with mixed case, digits and symbols (crypto random). */
function generateSecurePassword(length = 20): string {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*";
    const bytes = randomBytes(length);
    let password = "";
    for (let i = 0; i < length; i++) {
        password += alphabet[bytes[i] % alphabet.length];
    }
    return password;
}

export class ClusterBAdapter implements ProviderAdapter {
    readonly providerType = 'provider_b' as const;
    private client: AxiosInstance;
    private capabilities: ProviderCapabilities | null = null;
    private capabilitiesAt = 0;

    constructor() {
        this.client = axios.create({
            baseURL: API_URL,
            timeout: 25000,
            httpsAgent: new https.Agent({ keepAlive: true }),
            headers: {
                Accept: 'application/json',
                'User-Agent': 'CrateHost-Panel/1.0',
            },
        });
    }

    /** Fail fast instead of silently calling an empty or wrong endpoint. */
    private assertConfigured() {
        if (!API_URL || !API_KEY || !API_PASS) {
            throw new ProviderError({
                code: 'CONFIG',
                message: 'Secondary cluster API is not configured. Set VISIHOST_API_URL, VISIHOST_API_KEY and VISIHOST_API_PASS.',
                retryable: false,
            });
        }
    }

    private bandwidthToTraffic(bandwidth: any): { rx: number; tx: number; total: number } {
        const mbToBytes = (mb: number) => Math.round((Number(mb) || 0) * 1024 * 1024);
        const sum = (map: any) =>
            Object.values(map || {}).reduce((total: number, value: any) => total + (Number(value) || 0), 0);

        return {
            rx: mbToBytes(sum(bandwidth?.in)),
            tx: mbToBytes(sum(bandwidth?.out)),
            total: mbToBytes(Number(bandwidth?.used)) || mbToBytes(sum(bandwidth?.usage)),
        };
    }

    private async callApi(act: string, extraParams: Record<string, any> = {}, method: 'GET' | 'POST' = 'GET', data?: any) {
        this.assertConfigured();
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
            console.error(`[providers:cluster-b] API call error act=${act}:`, err?.message || err);
            throw new ProviderError({
                code: 'NETWORK',
                message: `Failed to connect to secondary cluster API: ${err?.message || 'timeout'}`,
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
            city: s.node?.location?.city ?? null,
            country: s.node?.location?.country ?? null,
            countryCode: s.node?.location?.countryCode ?? null,
            region: s.node?.location?.region ?? null,
        }));
    }

    async listUpstream(): Promise<any[]> {
        // `act=listvs` enumerates the VPS visible to this API key. Combine it
        // with already imported DB records and an optional comma separated
        // VISIHOST_VPS_IDS list so nothing disappears if the key is scoped.
        try {
            await connectDB();
            const ids = new Set<string>();

            try {
                const data = await this.callApi('listvs', {});
                const vs = data?.vs;
                if (vs && typeof vs === 'object') {
                    Object.keys(vs).forEach((id) => ids.add(String(id)));
                }
            } catch (e) {
                console.warn('[providers:cluster-b] list unavailable, falling back to known IDs:', e);
            }

            const dbServers = await Server.find({ providerType: { $in: ['provider_b','virtualizor'] } })
                .select('providerServerId')
                .lean();
            for (const s of dbServers) {
                if (s.providerServerId) ids.add(String(s.providerServerId));
            }
            for (const rawId of String(process.env.VISIHOST_VPS_IDS || process.env.VM2_VPS_IDS || '').split(',')) {
                const id = rawId.trim();
                if (id) ids.add(id);
            }

            if (ids.size === 0) return [];

            const results = await Promise.all(
                Array.from(ids).map(async (id) => {
                    try {
                        return await this.getUpstream(id);
                    } catch (e) {
                        console.warn(`[providers:cluster-b] Failed to fetch upstream for id=${id}:`, e);
                        return null;
                    }
                })
            );
            return results.filter(Boolean);
        } catch (e) {
            console.error('[providers:cluster-b] listUpstream failed:', e);
            return [];
        }
    }

    async getUpstream(id: string): Promise<any | null> {
        const data = await this.callApi('vpsmanage', { svs: id });
        if (!data || !data.info || typeof data.info !== 'object') {
            return null;
        }

        const info = data.info;
        const vps = info.vps || {};
        const hostname = info.hostname || vps.hostname || `vps-${id}`;
        const ipList = Array.isArray(info.ip)
            ? info.ip
            : typeof info.ip === 'string'
              ? [info.ip]
              : [];
        const ip = ipList[0] || (vps.ips && Object.values(vps.ips)[0]) || null;
        const isRunning = Number(info.status) === 1;
        const cores = Number(vps.cores) || 1;
        const ramMb = Number(vps.ram) || 1024;
        const diskGb = Number(vps.space) || 20;
        const traffic = this.bandwidthToTraffic(info.bandwidth);
        const bandwidthLimit = info.bandwidth?.limit
            ? `${Math.round(Number(info.bandwidth.limit) / 1024)} GB`
            : undefined;
        const osName = info.os?.name || vps.os_name || 'Linux';

        // Datacenter / node location from the upstream payload, when present.
        const locationCandidate =
            info.location && typeof info.location === 'object'
                ? info.location
                : vps.location && typeof vps.location === 'object'
                  ? vps.location
                  : null;
        const locationText =
            typeof info.location === 'string'
                ? info.location
                : typeof vps.location === 'string'
                  ? vps.location
                  : typeof vps.node === 'string'
                    ? vps.node
                    : null;
        const nodeLocation =
            locationCandidate || locationText
                ? {
                      location: {
                          city: locationCandidate?.city ?? null,
                          country: locationCandidate?.country ?? locationCandidate?.country_name ?? null,
                          countryCode:
                              locationCandidate?.country_code ?? locationCandidate?.countryCode ?? null,
                          region: locationCandidate?.region ?? null,
                          name: locationText ?? null,
                      },
                  }
                : null;

        // Only normalized, non-sensitive data is exposed to the browser.
        // The raw upstream payload may contain account-level fields and
        // the panel public key, so it must never be forwarded to clients.
        const safeRaw = {
            state: {
                status: isRunning ? 'running' : 'stopped',
                running: isRunning,
                cpu: null,
                memory: null,
                cpuPct: null,
                memUsedMb: null,
                cpuAvailable: false,
                memAvailable: false,
                trafficAvailable: Boolean(info.bandwidth),
            },
            network: { primary: { ipv4: ip ? [{ address: ip }] : [], limit: bandwidthLimit } },
            cpu: `${cores} Cores`,
            memory: `${ramMb} MB`,
            disk: `${diskGb} GB`,
            os: osName,
            hostname,
            node: nodeLocation,
            uefi: undefined,
        };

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
                // The upstream API does not report live CPU/RAM utilisation
                // through the end-user API. Null + availability flags let the
                // UI say "not reported" instead of inventing 0% / 0 MB.
                cpu: null,
                memory: null,
                cpuPct: null,
                memUsedMb: null,
                cpuAvailable: false,
                memAvailable: false,
                trafficAvailable: Boolean(info.bandwidth),
                cpu_count: cores,
                network: { primary: { traffic } },
            },
            cpu: `${cores} Cores`,
            memory: `${ramMb} MB`,
            ram: ramMb,
            cores,
            disk: `${diskGb} GB`,
            storage: [{ id: 'disk1', primary: true, capacity: `${diskGb} GB` }],
            network: {
                primary: {
                    ipv4: ip ? [{ address: ip }] : [],
                    limit: bandwidthLimit,
                },
            },
            ip,
            os: osName,
            node: nodeLocation,
            bandwidth: info.bandwidth || null,
            traffic,
            raw: safeRaw,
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
            planLabel: 'Standard VPS',
            createdAt: null,
            ipv4: raw.ip ? [raw.ip] : [],
            bandwidthLimitGb: raw.bandwidth?.limit ? Math.round(Number(raw.bandwidth.limit) / 1024) : null,
            disks: [{ id: 'primary', primary: true, capacity: raw.disk || '20 GB' }],
            state: {
                status: isRunning ? 'running' : 'stopped',
                running: isRunning,
                cpuPct: null,
                cpuAvailable: false,
                memUsedMb: null,
                memPct: null,
                memAvailable: false,
                memTotalMb: Number(raw.ram) || 1024,
                traffic: raw.traffic || { rx: 0, tx: 0, total: 0 },
                trafficAvailable: raw.state?.trafficAvailable ?? Boolean(raw.bandwidth),
            },
            raw,
        };
    }

    async getState(serverId: string): Promise<ProviderState | null> {
        const raw = await this.getUpstream(serverId);
        if (!raw) return null;

        const isRunning = raw.state?.running ?? false;
        const ram = Number(raw.ram) || 1024;
        return {
            status: isRunning ? 'running' : 'stopped',
            running: isRunning,
            cpuPct: null,
            cpuAvailable: false,
            memUsedMb: null,
            memPct: null,
            memAvailable: false,
            memTotalMb: ram,
            // The upstream end-user API does not expose live CPU/RAM usage.
            // Report bandwidth only instead of inventing utilisation figures.
            traffic: raw.traffic || this.bandwidthToTraffic(raw.bandwidth),
            trafficAvailable: raw.state?.trafficAvailable ?? Boolean(raw.bandwidth),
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
        // `opts.user` is the account whose password is reset (kept for signature
        // compatibility with existing control flows). The password itself is
        // always generated here — it must never be derived from the username.
        void opts;
        const newpass = generateSecurePassword();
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
                message: Object.values(res.error).join(', ') || 'Failed to change password on the upstream server',
            });
        }

        return { expectedPassword: newpass };
    }

    async getVNC(serverId: string): Promise<{ url: string } | null> {
        // Fetching act=vnc validates that the VPS exists and returns the VNC
        // endpoint details. The interactive console itself is the panel's
        // noVNC viewer page.
        const data = await this.callApi('vnc', { svs: serverId });
        if (!data?.info) return null;

        const url = `${API_URL}/index.php?act=vnc&svs=${encodeURIComponent(serverId)}&novnc=1`;
        return { url };
    }

    async getTasks(serverId: string): Promise<any[]> {
        return [];
    }

    async getBackups(serverId: string): Promise<ServerBackupRef[]> {
        return [];
    }

    async createBackup(serverId: string): Promise<ServerPowerResult> {
        return unsupported('This feature is not available for this server.');
    }

    async restoreBackup(serverId: string, backupId: string): Promise<ServerPowerResult> {
        return unsupported('This feature is not available for this server.');
    }

    async deleteBackup(serverId: string, backupId: string): Promise<ServerPowerResult> {
        return unsupported('This feature is not available for this server.');
    }

    async listMedia(serverId: string): Promise<any[]> {
        return [];
    }

    async getStorage(serverId: string): Promise<any[]> {
        const raw = await this.getUpstream(serverId);
        return raw?.storage || [];
    }

    async rebuild(serverId: string, opts: { osId: string; hostname?: string; password?: string }): Promise<ServerPowerResult> {
        return unsupported('This feature is not available for this server.');
    }

    async setRdns(serverId: string, ip: string, ptr: string): Promise<ServerPowerResult> {
        return unsupported('This feature is not available for this server.');
    }

    async mountIso(serverId: string, isoId: string): Promise<ServerPowerResult> {
        return unsupported('ISO mounting is not enabled.');
    }

    async unmountIso(serverId: string): Promise<ServerPowerResult> {
        return unsupported('ISO unmounting is not enabled.');
    }
}

export const clusterBAdapter = new ClusterBAdapter();
