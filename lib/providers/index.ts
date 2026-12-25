import { ProviderAdapter, ProviderCapabilities, ProviderType } from './types';
import { clusterAAdapter } from './cluster-a';
import { clusterBAdapter, clusterCAdapter } from './cluster-b';
import { visihostWebAdapter } from './visihost-web';
import { manualAdapter } from './manual';

export * from './types';
export { clusterAAdapter } from './cluster-a';
export { clusterBAdapter, clusterCAdapter } from './cluster-b';
export { visihostWebAdapter } from './visihost-web';
export { manualAdapter } from './manual';

export async function getCapabilities(providerType: ProviderType = 'provider_a'): Promise<ProviderCapabilities> {
    return getAdapter(providerType).getCapabilities();
}

export function normalizeProviderType(providerType?: string | null): ProviderType {
    const type = String(providerType || 'provider_a').toLowerCase();
    if (type === 'manual') return 'manual';
    if (['provider_c', 'ateex', 'ateexcloud'].includes(type)) return 'provider_c';
    if (['provider_b', 'virtualizor', 'visihost'].includes(type)) return 'provider_b';
    return 'provider_a';
}

export function getAdapter(providerType?: string | null): ProviderAdapter {
    const type = normalizeProviderType(providerType);
    if (type === 'manual') return manualAdapter;
    if (type === 'provider_c') return clusterCAdapter;
    if (type === 'provider_b') return clusterBAdapter;
    return clusterAAdapter;
}

/** Select the adapter for a DB server record. */
export function getAdapterForServer(server: {
    providerType?: string | null;
    providerServerId?: string | null;
}): ProviderAdapter {
    const pid = String(server?.providerServerId || '');
    if (
        (pid.startsWith('vh:') || /^[a-f0-9]{24}$/i.test(pid)) &&
        process.env.VISIHOST_WEB_USER &&
        process.env.VISIHOST_WEB_PASS
    ) {
        return visihostWebAdapter;
    }
    return getAdapter(server?.providerType);
}

/**
 * Best-effort classification of a server into provider type.
 * Used by migration for legacy records that predate providerType.
 */
const AWS_INSTANCE_PATTERN = /(t2|t3|t3a|t4g|m5|m6i|m7i|c5|c6i|c7i|r5|r6i|r7i|z1d|i3|i4i|g5|p3|p4)\.\w+/i;
const AWS_INSTANCE_ID_PATTERN = /^i-[a-z0-9]{8,17}$/;

export function guessProviderType(value: {
    providerServerId?: string | null;
    legacyId?: string | null;
    name?: string | null;
    cpu?: string | null;
    ram?: string | null;
}): ProviderType {
    const id = String(value.providerServerId ?? (value as any).legacyId ?? (value as any).legacyProviderId ?? (value as any).virtfusionId ?? '');
    const name = `${value.name || ''} ${value.cpu || ''} ${value.ram || ''}`;

    if (AWS_INSTANCE_ID_PATTERN.test(id)) return 'manual';
    if (AWS_INSTANCE_PATTERN.test(name)) return 'manual';
    // numeric ids map to cluster A by default
    if (/^\d+$/.test(id)) return 'provider_a';
    if (id) return 'manual';
    return 'provider_a';
}
