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

interface VisiHostRawServer {
    id: string;
    vpsid?: string | number;
    hostname?: string;
    status?: number | string;
    suspended?: number | boolean;
    locked?: number | boolean;
    ram?: string | number;
    disk?: string | number;
    cores?: string | number;
    bandwidth_limit?: string | number;
    bandwidth_used?: string | number;
    ip?: string;
    os?: string;
}

const SESSION_TTL_MS = 15 * 60 * 1000;

export class VisiHostWebAdapter implements ProviderAdapter {
    readonly providerType = "provider_b" as const;
    private cookie: string | null = null;
    private cookieAt = 0;

    private get baseUrl(): string {
        return (process.env.VISIHOST_WEB_URL || "https://vps2.visihost.in").replace(/\/+$/, "");
    }

    private get username(): string {
        return process.env.VISIHOST_WEB_USER || "";
    }

    private get password(): string {
        return process.env.VISIHOST_WEB_PASS || "";
    }

    private assertConfigured() {
        if (!this.baseUrl.startsWith("https://") || !this.username || !this.password) {
            throw new ProviderError({
                code: "CONFIG",
                message: "VisiHost web provider credentials are not configured.",
                retryable: false,
            });
        }
    }

    private extractCookies(res: Response): string {
        const anyHeaders = res.headers as unknown as { getSetCookie?: () => string[] };
        const raw = typeof anyHeaders.getSetCookie === "function"
            ? anyHeaders.getSetCookie()
            : (res.headers.get("set-cookie") ? [res.headers.get("set-cookie") as string] : []);
        return raw.map((c) => c.split(";")[0]?.trim()).filter(Boolean).join("; ");
    }

    private async login(): Promise<string> {
        this.assertConfigured();
        const body = new URLSearchParams({
            username: this.username,
            password: this.password,
        });

        const res = await fetch(`${this.baseUrl}/auth/login`, {
            method: "POST",
            redirect: "manual",
            headers: {
                "Content-Type": "application/x-www-form-urlencoded",
                Referer: `${this.baseUrl}/auth/login`,
                "User-Agent": "CrateHost-Panel/1.0",
            },
            body,
        });

        const cookie = this.extractCookies(res);
        const location = res.headers.get("location") || "";
        if (!cookie || (res.status >= 400) || location.includes("/auth/login")) {
            throw new ProviderError({
                code: "UNAUTHORIZED",
                message: "VisiHost login failed. Verify VISIHOST_WEB_USER / VISIHOST_WEB_PASS.",
                retryable: false,
            });
        }

        this.cookie = cookie;
        this.cookieAt = Date.now();
        return cookie;
    }

    private async getCookie(forceRefresh = false): Promise<string> {
        if (!forceRefresh && this.cookie && Date.now() - this.cookieAt < SESSION_TTL_MS) {
            return this.cookie;
        }
        return this.login();
    }

    private async fetchStats(retry = true): Promise<VisiHostRawServer[]> {
        const cookie = await this.getCookie(!retry);
        const res = await fetch(`${this.baseUrl}/client/api/dashboard/stats`, {
            method: "GET",
            redirect: "manual",
            headers: {
                Cookie: cookie,
                Accept: "application/json",
                "User-Agent": "CrateHost-Panel/1.0",
            },
            cache: "no-store",
        });

        if ((res.status === 401 || res.status === 403 || res.status === 302) && retry) {
            this.cookie = null;
            return this.fetchStats(false);
        }
        if (!res.ok) {
            throw new ProviderError({
                code: "NETWORK",
                message: `VisiHost returned HTTP ${res.status}.`,
                retryable: true,
            });
        }

        const data = (await res.json()) as { servers?: VisiHostRawServer[] };
        return Array.isArray(data?.servers) ? data.servers : [];
    }

    private findMatching(servers: VisiHostRawServer[], serverId: string): VisiHostRawServer | null {
        const clean = String(serverId).replace(/^vh:/i, "").trim();
        return (
            servers.find(
                (s) =>
                    String(s.id) === clean ||
                    String(s.vpsid || "") === clean ||
                    String(s.ip || "") === clean ||
                    String(s.hostname || "").toLowerCase() === clean.toLowerCase()
            ) || null
        );
    }

    private mapStatus(s: VisiHostRawServer): "RUNNING" | "STOPPED" | "SUSPENDED" | "UNKNOWN" {
        if (s.suspended === 1 || s.suspended === true) return "SUSPENDED";
        if (Number(s.status) === 1 || String(s.status).toLowerCase() === "running") return "RUNNING";
        if (Number(s.status) === 0 || String(s.status).toLowerCase() === "stopped") return "STOPPED";
        return "UNKNOWN";
    }

    async getCapabilities(): Promise<ProviderCapabilities> {
        return {
            liveStats: false,
            power: true,
            rebuild: false,
            resetPassword: false,
            rename: false,
            rdns: false,
            isoMount: false,
            backups: false,
            backupsRestore: false,
            osList: false,
            storageDetail: true,
            networkInfo: true,
            vnc: false,
            tasks: false,
            detail: true,
            upstreamList: true,
        };
    }

    async probeCapabilities(): Promise<ProviderCapabilities> {
        return this.getCapabilities();
    }

    async listSummary(): Promise<ProviderServerSummary[]> {
        const rows = await this.fetchStats();
        return rows.map((s) => {
            const st = this.mapStatus(s);
            return {
                id: `vh:${s.id}`,
                name: s.hostname || s.ip || `VisiHost ${s.vpsid || s.id}`,
                memory: s.ram ? `${Math.round(Number(s.ram) / 1024)} GB` : null,
                cpu: s.cores ? `${s.cores} vCPU` : null,
                state: { status: st, running: st === "RUNNING" },
                ip: s.ip || null,
            };
        });
    }

    async listUpstream(): Promise<any[]> {
        return this.fetchStats();
    }

    async getUpstream(id: string): Promise<any | null> {
        const rows = await this.fetchStats();
        return this.findMatching(rows, id);
    }

    async getDetail(serverId: string): Promise<ProviderDetail | null> {
        const s = await this.getUpstream(serverId);
        if (!s) return null;
        return {
            id: `vh:${s.id}`,
            name: s.hostname || s.ip || `VisiHost ${s.vpsid || s.id}`,
            hostname: s.hostname || null,
            ip: s.ip || null,
            ipv4: s.ip || null,
            os: s.os || null,
            cpu: s.cores ? `${s.cores} vCPU` : null,
            memory: s.ram ? `${s.ram} MB` : null,
            disk: s.disk ? `${s.disk} GB` : null,
            state: {
                status: this.mapStatus(s),
                running: this.mapStatus(s) === "RUNNING",
                cpuAvailable: false,
                memAvailable: false,
            },
        } as unknown as ProviderDetail;
    }

    async getState(serverId: string): Promise<ProviderState | null> {
        const s = await this.getUpstream(serverId);
        if (!s) return null;
        const st = this.mapStatus(s);
        return {
            status: st,
            running: st === "RUNNING",
            cpuAvailable: false,
            memAvailable: false,
        } as unknown as ProviderState;
    }

    async power(serverId: string, action: PowerAction): Promise<ServerPowerResult> {
        const s = await this.getUpstream(serverId);
        if (!s) {
            return {
                success: false,
                error: { code: "NOT_FOUND", message: "Server not found on VisiHost.", retryable: false },
            };
        }

        const mapped = action === "boot" ? "start" : action === "restart" ? "restart" : "stop";
        const execAction = async (retry: boolean): Promise<ServerPowerResult> => {
            const cookie = await this.getCookie(!retry);
            const res = await fetch(
                `${this.baseUrl}/client/action/${encodeURIComponent(String(s.id))}/${mapped}`,
                {
                    method: "POST",
                    redirect: "manual",
                    headers: {
                        Cookie: cookie,
                        Accept: "application/json",
                        "User-Agent": "CrateHost-Panel/1.0",
                    },
                }
            );
            if ((res.status === 401 || res.status === 403 || res.status === 302) && retry) {
                this.cookie = null;
                return execAction(false);
            }
            const data = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
            if (!res.ok || !data.success) {
                return {
                    success: false,
                    error: {
                        code: "UNKNOWN",
                        message: data.error || `VisiHost ${mapped} failed (HTTP ${res.status}).`,
                        retryable: true,
                    },
                };
            }
            return { success: true, data };
        };

        return execAction(true);
    }

    async resetPassword(_serverId: string): Promise<ResetPasswordResult> {
        return unsupported("Password reset is not available via the VisiHost web panel.");
    }

    async getVNC(_serverId: string): Promise<{ url: string } | null> {
        return unsupported("VNC console is not available via the VisiHost web panel.");
    }

    async getTasks(_serverId: string): Promise<any[]> {
        return [];
    }

    async getBackups(_serverId: string): Promise<ServerBackupRef[]> {
        return [];
    }

    async createBackup(_serverId: string): Promise<ServerPowerResult> {
        return unsupported("Backups are not available via the VisiHost web panel.");
    }

    async restoreBackup(_serverId: string, _backupId: string): Promise<ServerPowerResult> {
        return unsupported("Backups are not available via the VisiHost web panel.");
    }

    async deleteBackup(_serverId: string, _backupId: string): Promise<ServerPowerResult> {
        return unsupported("Backups are not available via the VisiHost web panel.");
    }

    async listMedia(_serverId: string): Promise<any[]> {
        return [];
    }

    async getStorage(_serverId: string): Promise<any[]> {
        return [];
    }

    async rebuild(_serverId: string): Promise<ServerPowerResult> {
        return unsupported("OS rebuild is not available via the VisiHost web panel.");
    }

    async setRdns(_serverId: string): Promise<ServerPowerResult> {
        return unsupported("rDNS is not available via the VisiHost web panel.");
    }

    async mountIso(_serverId: string): Promise<ServerPowerResult> {
        return unsupported("ISO mounting is not available via the VisiHost web panel.");
    }

    async unmountIso(_serverId: string): Promise<ServerPowerResult> {
        return unsupported("ISO unmounting is not available via the VisiHost web panel.");
    }
}

export const visihostWebAdapter = new VisiHostWebAdapter();
