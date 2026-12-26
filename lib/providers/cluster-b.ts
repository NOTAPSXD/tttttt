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
    OsTemplate,
    ServerBackupRef,
    ServerPowerResult,
    unsupported,
} from "./types";
import { connectDB, Server } from "@/lib/db";

function account(type: 'provider_b' | 'provider_c') {
    const third = type === 'provider_c';
    const prefixes = third ? ['ATEEX', 'VM3'] : ['VISIHOST', 'VM2', 'VIRTUALIZOR'];
    const prefix = prefixes.find(p => process.env[p + '_API_KEY'] || process.env[p + '_API_PASS']) ?? prefixes[0];
    return {
        url: (process.env[prefix + '_API_URL'] || (third ? 'https://vps.ateex.cloud:4083' : '')).replace(/(?:\/index\.php)?\/*$/, ''),
        key: process.env[prefix + '_API_KEY'],
        pass: process.env[prefix + '_API_PASS'],
        ids: process.env[prefix + '_VPS_IDS'] || '',
    };
}

function confirmed(data: any) {
    return data.done === true || data.done === 1 || data.done === '1' || Boolean(data.done?.msg);
}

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
    private readonly config: ReturnType<typeof account>;
    private client: AxiosInstance;
    private capabilities: ProviderCapabilities | null = null;
    private capabilitiesAt = 0;

    constructor(readonly providerType: 'provider_b' | 'provider_c' = 'provider_b') {
        this.config = account(providerType);
        this.client = axios.create({
            baseURL: this.config.url,
            maxRedirects: 0,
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
        if (!this.config.url.startsWith('https://') || !this.config.key || !this.config.pass) {
            throw new ProviderError({
                code: 'CONFIG',
                message: 'Server connection is not configured.',
                retryable: false,
            });
        }
    }

    private bandwidthToTraffic(bandwidth: any): { rx: number; tx: number; total: number } {
        const mbToBytes = (mb: number) => Math.round((Number(mb) || 0) * 1024 * 1024);
        const sum = (map: any) =>
            typeof map !== "object" ? Number(map) || 0 : Object.values(map || {}).reduce((total: number, value: any) => total + (Number(value) || 0), 0);

        return {
            rx: mbToBytes(sum(bandwidth?.in)),
            tx: mbToBytes(sum(bandwidth?.out)),
            total: mbToBytes(Number(bandwidth?.used)) || mbToBytes(sum(bandwidth?.usage)) || mbToBytes(sum(bandwidth?.in) + sum(bandwidth?.out)),
        };
    }

    private async callApi(act: string, extraParams: Record<string, any> = {}, method: 'GET' | 'POST' = 'GET', data?: any) {
        this.assertConfigured();
        if ('svs' in extraParams) {
            const id = String(extraParams.svs).replace(this.providerType === 'provider_c' ? /^c:/ : /^b:/, '');
            if (!/^[1-9]\d*$/.test(id)) throw new ProviderError({code:'NOT_FOUND', message:'Invalid server ID.'});
            extraParams = { ...extraParams, svs: id };
        }
        const check = (data: any) => {
            if (act === 'vpsmanage' && data?.error) {
                const errors = typeof data.error === 'object' ? Object.values(data.error) : [data.error];
                if (errors.length === 1 && /^(?:the )?(?:requested )?(?:vps|virtual server)(?: id)?(?: \d+)? (?:was not found|not found|does not exist|has been deleted)[.!]?$/i.test(String(errors[0]).trim())) {
                    throw new ProviderError({code:'NOT_FOUND',message:'Server not found.'});
                }
            }
            if (!data || typeof data !== 'object' || Array.isArray(data) ||
                (data.error && Object.keys(data.error).length) || data.error === true ||
                (data.vpsid && extraParams.svs && String(data.vpsid) !== extraParams.svs)) {
                throw new ProviderError({ code: 'UNKNOWN', message: 'The server request was rejected.' });
            }
            return data;
        };
        try {
            const params = {
                api: 'json',
                apikey: this.config.key,
                apipass: this.config.pass,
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
                return check(res.data);
            } else {
                const res = await this.client.get('/index.php', { params });
                return check(res.data);
            }
        } catch (err: any) {
            if (err instanceof ProviderError) throw err;
            throw new ProviderError({code:'NETWORK', message:'Server connection failed.', retryable:true});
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
            rebuild: true,
            resetPassword: true,
            rename: true,
            rdns: false,
            isoMount: false,
            backups: false,
            backupsRestore: false,
            osList: true,
            storageDetail: true,
            networkInfo: true,
            vnc: false,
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

    // Reconciliation must never substitute locally cached IDs for a failed catalog.
    async inventoryIds(): Promise<string[]> {
        const data = await this.callApi('listvs');
        const rows = data.vs;
        if (!rows || typeof rows !== 'object' || data.next || Number(data.total) > Object.keys(rows).length) {
            throw new Error('Incomplete catalog');
        }
        const ids = Object.entries(rows).map(([key, row]:[string,any])=>{
            const id=String(row?.vpsid ?? (Array.isArray(rows) ? '' : key));
            if (!/^[1-9]\d*$/.test(id) || !row || typeof row !== 'object') throw new Error('Invalid inventory entry');
            return this.providerType === 'provider_c' ? 'c:'+id : id;
        });
        if (new Set(ids).size !== ids.length) throw new Error('Duplicate inventory entry');
        return ids;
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
                    Object.entries(vs).forEach(([key, value]: [string, any]) => ids.add(String(value?.vpsid || key)));
                }
            } catch (e) {
                console.warn('[providers:cluster-b] list unavailable, falling back to known IDs:', e);
            }

            const dbServers = await Server.find({ providerType: { $in: this.providerType === 'provider_c' ? ['provider_c'] : ['provider_b','virtualizor'] } })
                .select('providerServerId')
                .lean();
            for (const s of dbServers) {
                if (s.providerServerId) ids.add(String(s.providerServerId).replace(/^[bc]:/, ''));
            }
            for (const rawId of String(this.config.ids).split(',')) {
                const id = rawId.trim();
                if (id) ids.add(id);
            }

            if (ids.size === 0) return [];

            const results = await Promise.all(
                Array.from(ids).map(async (id) => {
                    try {
                        return await this.getUpstream(id, false);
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

    async getUpstream(id: string, metrics = true): Promise<any | null> {
        const data = await this.callApi('vpsmanage', { svs: id });
        if (!data || !data.info || typeof data.info !== 'object') {
            return null;
        }

        const info = data.info;
        id = id.replace(/^[bc]:/, '');
        const actual = info.vps?.vpsid ?? info.vpsid;
        if ((actual != null && String(actual) !== id) || (!info.vps && !info.hostname)) return null;
        const vps = info.vps || {};
        const hostname = info.hostname || vps.hostname || `vps-${id}`;
        const ipList = Array.isArray(info.ip)
            ? info.ip
            : typeof info.ip === 'string'
              ? [info.ip]
              : [];
        const ip = ipList[0] || (vps.ips && Object.values(vps.ips)[0]) || null;
        const status = info.status ?? vps.status ?? data.status;
        if (status == null || status === '') return null;
        const isRunning = Number(status) === 1;
        const [cpu, ram] = isRunning && metrics ? await Promise.all([
            this.callApi('cpu', { svs:id }).catch(() => null),
            this.callApi('ram', { svs:id }).catch(() => null),
        ]) : [null, null];
        const reading = (value: unknown) => {
            const n = typeof value === 'string' && value.trim() ? Number(value) : value;
            return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null;
        };
        const cpuPct = reading(cpu?.cpu?.percent);
        const memUsedMb = reading(ram?.ram?.used);
        const memPct = reading(ram?.ram?.percent);
        const cores = Number(vps.cores) || 0;
        const ramMb = Number(vps.ram) || Number(ram?.ram?.limit) || 0;
        const diskGb = Number(vps.space) || 0;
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
                cpuPct, memUsedMb, memPct,
                cpuAvailable: cpuPct != null,
                memAvailable: memUsedMb != null || memPct != null,
                trafficAvailable: Boolean(info.bandwidth && [info.bandwidth.used, info.bandwidth.in, info.bandwidth.out, info.bandwidth.usage].some(v => v != null)),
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
            id: this.providerType === 'provider_c' ? 'c:' + id : id,
            vpsid: String(id),
            uuid: vps.uuid || info.uuid || null,
            verifiedId: actual != null || data.vpsid != null,
            name: hostname,
            hostname,
            status: isRunning ? 'RUNNING' : 'STOPPED',
            state: {
                status: isRunning ? 'running' : 'stopped',
                running: isRunning,
                cpu: null,
                memory: null,
                cpuPct, memUsedMb, memPct,
                cpuAvailable: cpuPct != null,
                memAvailable: memUsedMb != null || memPct != null,
                trafficAvailable: Boolean(info.bandwidth && [info.bandwidth.used, info.bandwidth.in, info.bandwidth.out, info.bandwidth.usage].some(v => v != null)),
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
            disks: [{ id: 'primary', primary: true, capacity: raw.disk || null }],
            state: {
                status: isRunning ? 'running' : 'stopped',
                running: isRunning,
                cpuPct: raw.state.cpuPct,
                cpuAvailable: raw.state.cpuAvailable,
                memUsedMb: raw.state.memUsedMb,
                memPct: raw.state.memPct,
                memAvailable: raw.state.memAvailable,
                memTotalMb: Number(raw.ram) || 0,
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
        const ram = Number(raw.ram) || 0;
        return {
            status: isRunning ? 'running' : 'stopped',
            running: isRunning,
            cpuPct: raw.state.cpuPct,
            cpuAvailable: raw.state.cpuAvailable,
            memUsedMb: raw.state.memUsedMb,
            memPct: raw.state.memPct,
            memAvailable: raw.state.memAvailable,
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

        const data = await this.callApi(act, { svs: serverId, do: 1 });
        return {
            success: confirmed(data),
        };
    }

    async resetPassword(serverId: string, opts?: { user?: string; password?: string }): Promise<ResetPasswordResult> {
        // `opts.user` is kept for signature compatibility. When the caller provides
        // a validated password we pass it through; otherwise generate a random 20-char password.
        void opts?.user;
        const requested = typeof opts?.password === 'string' ? opts.password.trim() : '';
        const newpass = requested.length >= 8 ? requested : generateSecurePassword();
        const postData = {
            changepass: '1',
            changepass_submit: 'Change Password',
            newpass,
            conf: newpass,
        };

        const res = await this.callApi('changepassword', { svs: serverId }, 'POST', postData);
        if (!confirmed(res)) throw new ProviderError({code:'UNKNOWN', message:'Password change was not confirmed.'});
        return { expectedPassword: newpass };
    }

    async getVNC(_serverId: string): Promise<{url:string} | null> {
        return null;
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

    async listOsTemplates(serverId: string): Promise<OsTemplate[]> {
        try {
            const res = await this.callApi('ostemplate', { svs: serverId }, 'GET');
            const rawMap = res?.oslist || res?.ostemplates || res?.data?.oslist || {};
            const out: OsTemplate[] = [];
            if (rawMap && typeof rawMap === 'object') {
                for (const [groupOrKey, value] of Object.entries(rawMap)) {
                    if (value && typeof value === 'object' && !Array.isArray(value)) {
                        const obj = value as Record<string, any>;
                        if (obj.name || obj.os_name) {
                            const id = String(obj.osid ?? obj.id ?? groupOrKey);
                            out.push({
                                id,
                                name: String(obj.name || obj.os_name),
                                group: obj.distro ? String(obj.distro) : undefined,
                                version: obj.version ? String(obj.version) : undefined,
                            });
                        } else {
                            // Virtualizor nested map: { ubuntu: { "123": { name: "Ubuntu 22.04" } } }
                            for (const [subId, subVal] of Object.entries(obj)) {
                                if (subVal && typeof subVal === 'object') {
                                    const s = subVal as Record<string, any>;
                                    out.push({
                                        id: String(s.osid ?? s.id ?? subId),
                                        name: String(s.name || s.os_name || `OS ${subId}`),
                                        group: groupOrKey,
                                        version: s.version ? String(s.version) : undefined,
                                    });
                                } else if (typeof subVal === 'string') {
                                    out.push({
                                        id: String(subId),
                                        name: subVal,
                                        group: groupOrKey,
                                    });
                                }
                            }
                        }
                    }
                }
            }
            return out;
        } catch {
            return [];
        }
    }

    async rebuild(serverId: string, opts: { osId: string; hostname?: string; password?: string }): Promise<ServerPowerResult> {
        try {
            const newpass = opts.password && opts.password.trim().length >= 8
                ? opts.password.trim()
                : generateSecurePassword();
            const postData: Record<string, string> = {
                reinsos: '1',
                newos: opts.osId,
                newpass,
                conf: newpass,
                ...(opts.hostname ? { hostname: opts.hostname } : {}),
            };
            const res = await this.callApi('ostemplate', { svs: serverId }, 'POST', postData);
            if (!confirmed(res)) {
                return {
                    success: false,
                    error: { code: 'UNKNOWN', message: 'OS reinstall was not confirmed by provider.', retryable: false },
                };
            }
            return { success: true, data: { ok: true, expectedPassword: opts.password ? undefined : newpass } };
        } catch (e) {
            const err = e instanceof ProviderError ? e : new ProviderError({ code: 'UNKNOWN', message: 'OS reinstall failed.', retryable: false });
            return { success: false, error: err.toPayload() };
        }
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

export const clusterCAdapter = new ClusterBAdapter('provider_c');
export const clusterBAdapter = new ClusterBAdapter();
