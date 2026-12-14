import type { ServerStatus, ServerTone, ServerStatusLabel } from '@/lib/clientserver';
import type { ProviderState, ProviderType } from '@/lib/providers/types';

export interface StatusSource {
    providerType?: ProviderType | string | null;
    /** Live provider data. null means the provider did not return live state. */
    state?: ProviderState | null;
    /** Provider call failed / feature unsupported for this server type. */
    providerUnavailable?: boolean;
    /** Last-known status cached on the Server record. */
    cachedStatus?: string | null;
    suspended?: boolean;
}

const KNOWN_STATES: ServerStatusLabel[] = [
    'RUNNING',
    'STOPPED',
    'OFFLINE',
    'SUSPENDED',
    'PROVISIONING',
    'UNKNOWN',
];

const toneForStatus = (label: ServerStatusLabel): ServerTone => {
    switch (label) {
        case 'RUNNING':
            return 'success';
        case 'STOPPED':
        case 'OFFLINE':
            return 'danger';
        case 'SUSPENDED':
            return 'warning';
        case 'PROVISIONING':
            return 'info';
        default:
            return 'muted';
    }
};

const resolveCached = (cachedStatus: string | null | undefined): ServerStatus | null => {
    if (!cachedStatus) return null;
    const normalized = String(cachedStatus).toUpperCase() as ServerStatusLabel;
    if (!KNOWN_STATES.includes(normalized)) return null;
    return { label: normalized, tone: toneForStatus(normalized) };
};

/**
 * Single source of truth for a server's displayed status.
 * Provider state wins; the DB cached status is the fallback; "—" only when
 * neither has anything meaningful (resolver returns UNKNOWN).
 */
export function resolveServerStatus(source: StatusSource): ServerStatus {
    if (source.suspended) {
        return { label: 'SUSPENDED', tone: 'warning' };
    }

    const isManual = String(source.providerType || 'provider_a') === 'manual';

    if (source.state) {
        if (source.state.running === true) {
            return { label: 'RUNNING', tone: 'success' };
        }
        if (isManual) {
            // Health-check adapters only know online/offline.
            return { label: 'OFFLINE', tone: 'danger' };
        }
        const raw = String(source.state.status || source.cachedStatus || '').toUpperCase();
        if (raw === 'RUNNING') return { label: 'RUNNING', tone: 'success' };
        if (raw === 'STOPPED' || raw === 'OFF' || raw === 'SHUTDOWN' || raw === 'POWERED OFF') {
            return { label: 'STOPPED', tone: 'danger' };
        }
        if (raw === 'INSTALLING' || raw === 'PROVISIONING' || raw === 'REBUILDING' || raw === 'SUSPENDED') {
            return {
                label: raw === 'SUSPENDED' ? 'SUSPENDED' : 'PROVISIONING',
                tone: raw === 'SUSPENDED' ? 'warning' : 'info',
            };
        }
        return { label: 'UNKNOWN', tone: 'muted' };
    }

    if (isManual && source.providerUnavailable !== false) {
        // A manual host we cannot reach right now.
        return { label: 'OFFLINE', tone: 'danger' };
    }

    const cached = resolveCached(source.cachedStatus);
    if (cached) return cached;

    return { label: 'UNKNOWN', tone: 'muted' };
}

function parsePercentOrNull(value: unknown): number | null {
    if (value == null || value === '') return null;
    const parsed = parseFloat(String(value).replace('%', '').trim());
    return Number.isFinite(parsed) ? Math.max(0, Math.min(100, parsed)) : null;
}

/** Normalize a legacy raw upstream payload into a normalized ProviderState. */
export function providerStateFromRaw(raw: Record<string, any> | null | undefined): ProviderState | null {
    if (!raw?.state) return null;
    const s = raw.state;
    const memTotalMb = parseMemoryMb(String(raw.memory || ''));

    const cpuPct = s.cpuAvailable === false
        ? null
        : parsePercentOrNull(s.cpu ?? s.cpuPct ?? raw.cpuUsage);
    const cpuAvailable = s.cpuAvailable ?? cpuPct != null;

    let memUsedMb: number | null = null;
    let memPct: number | null = null;
    if (s.memAvailable !== false) {
        const memRaw = s.memory ?? s.memUsedMb ?? raw.memoryUsed;
        if (memRaw != null && memRaw !== '') {
            const memStr = String(memRaw).toUpperCase();
            const num = parseFloat(memStr);
            if (Number.isFinite(num) && num >= 0) {
                if (memStr.includes('%')) {
                    memPct = Math.max(0, Math.min(100, num));
                    memUsedMb = memTotalMb > 0 ? Math.round((memPct / 100) * memTotalMb) : null;
                } else {
                    memUsedMb = memStr.includes('GB')
                        ? Math.round(num * 1024)
                        : memStr.includes('TB')
                          ? Math.round(num * 1024 * 1024)
                          : Math.round(num);
                    memPct = memTotalMb > 0 ? Math.max(0, Math.min(100, (memUsedMb / memTotalMb) * 100)) : null;
                }
            }
        }
    }
    const memAvailable = s.memAvailable ?? memUsedMb != null;

    const traffic = s.network?.primary?.traffic;
    const trafficAvailable = s.trafficAvailable ?? (
        traffic != null &&
        ['rx', 'tx', 'total'].some((key) => Number.isFinite(Number(traffic[key])))
    );

    return {
        status: String(s.status || ''),
        running: !!s.running,
        cpuPct: cpuAvailable ? cpuPct : null,
        cpuAvailable,
        memUsedMb: memAvailable ? memUsedMb : null,
        memPct: memAvailable || memPct != null ? memPct : null,
        memAvailable,
        memTotalMb,
        traffic: {
            rx: Number(traffic?.rx || 0),
            tx: Number(traffic?.tx || 0),
            total: Number(traffic?.total || 0),
        },
        trafficAvailable,
    };
}

function parseMemoryMb(value: string): number {
    const str = String(value).toUpperCase();
    const num = parseFloat(str);
    if (!Number.isFinite(num)) return 0;
    if (str.includes('TB')) return Math.round(num * 1024 * 1024);
    if (str.includes('GB')) return Math.round(num * 1024);
    return Math.round(num);
}