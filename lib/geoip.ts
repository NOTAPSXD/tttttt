import axios from "axios";

/**
 * Server-side IP geolocation used when neither the provider nor the stored
 * record knows where a server lives.
 *
 * Default provider is ipwho.is (HTTPS, no API key). Set GEOIP_PROVIDER to
 * `ipinfo` (with IPINFO_TOKEN) or `ipapi` to use a different service.
 * Lookups are cached in-process and should be persisted to the Server record
 * by lib/location.ts so subsequent requests never call the network again.
 */

export interface GeoLocation {
    city: string | null;
    country: string | null;
    countryCode: string | null;
    region: string | null;
    source: string;
}

const POSITIVE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const NEGATIVE_TTL_MS = 60 * 60 * 1000; // 1 hour
const REQUEST_TIMEOUT_MS = 6000;

const cache = new Map<string, { at: number; value: GeoLocation | null }>();
const inFlight = new Map<string, Promise<GeoLocation | null>>();

/** Reject loopback, RFC1918 and other addresses that can never be geolocated. */
export function isPublicIp(ip: string): boolean {
    const clean = String(ip || "").trim();
    if (!clean) return false;

    if (clean.includes(":")) {
        const lower = clean.toLowerCase();
        return !(
            lower === "::1" ||
            lower.startsWith("fe80:") ||
            lower.startsWith("fc00:") ||
            lower.startsWith("fd00:")
        );
    }

    const parts = clean.split(".").map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
        return false;
    }
    if (parts[0] === 0 || parts[0] === 10 || parts[0] === 127) return false;
    if (parts[0] === 169 && parts[1] === 254) return false;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return false;
    if (parts[0] === 192 && parts[1] === 168) return false;
    if (parts[0] >= 224) return false;
    return true;
}

/** Convert an ISO 3166-1 alpha-2 code into a readable country name. */
export function countryNameFromCode(code?: string | null): string | null {
    if (!code) return null;
    const upper = code.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(upper)) return null;
    try {
        const display = new Intl.DisplayNames(["en"], { type: "region" });
        const name = display.of(upper);
        return name && name !== upper ? name : upper;
    } catch {
        return upper;
    }
}

function normalize(input: {
    city?: unknown;
    country?: unknown;
    countryCode?: unknown;
    region?: unknown;
    source: string;
}): GeoLocation | null {
    const text = (value: unknown): string | null => {
        if (typeof value !== "string") return null;
        const trimmed = value.trim();
        return trimmed.length > 0 ? trimmed : null;
    };

    const countryCode = text(input.countryCode)?.toUpperCase() ?? null;
    const country = text(input.country) ?? countryNameFromCode(countryCode);
    const city = text(input.city);
    const region = text(input.region);

    if (!city && !country && !countryCode) return null;
    return { city, country, countryCode, region, source: input.source };
}

async function lookupWithIpWhoIs(ip: string): Promise<GeoLocation | null> {
    const res = await axios.get(`https://ipwho.is/${encodeURIComponent(ip)}`, {
        timeout: REQUEST_TIMEOUT_MS,
        headers: { Accept: "application/json" },
    });
    const data = res.data;
    if (!data || data.success === false) return null;
    return normalize({
        city: data.city,
        country: data.country,
        countryCode: data.country_code,
        region: data.region,
        source: "geoip:ipwhois",
    });
}

async function lookupWithIpInfo(ip: string, token: string): Promise<GeoLocation | null> {
    const res = await axios.get(`https://ipinfo.io/${encodeURIComponent(ip)}/json`, {
        timeout: REQUEST_TIMEOUT_MS,
        headers: { Accept: "application/json" },
        params: { token },
    });
    const data = res.data;
    if (!data || data.bogon) return null;
    return normalize({
        city: data.city,
        country: countryNameFromCode(data.country),
        countryCode: data.country,
        region: data.region,
        source: "geoip:ipinfo",
    });
}

async function lookupWithIpApi(ip: string): Promise<GeoLocation | null> {
    const res = await axios.get(`https://ipapi.co/${encodeURIComponent(ip)}/json/`, {
        timeout: REQUEST_TIMEOUT_MS,
        headers: { Accept: "application/json" },
    });
    const data = res.data;
    if (!data || data.error) return null;
    return normalize({
        city: data.city,
        country: data.country_name,
        countryCode: data.country_code,
        region: data.region,
        source: "geoip:ipapi",
    });
}

/**
 * Resolve an IP to a city/country. Returns null when the address is private,
 * the provider is disabled, or every configured provider fails.
 */
export async function lookupIpLocation(ip: string | null | undefined): Promise<GeoLocation | null> {
    if (process.env.GEOIP_ENABLED === "false") return null;
    const clean = String(ip || "").trim();
    if (!isPublicIp(clean)) return null;

    const cached = cache.get(clean);
    if (cached && Date.now() - cached.at < (cached.value ? POSITIVE_TTL_MS : NEGATIVE_TTL_MS)) {
        return cached.value;
    }

    const existing = inFlight.get(clean);
    if (existing) return existing;

    const request = (async () => {
        const provider = String(process.env.GEOIP_PROVIDER || "").toLowerCase();
        const token = process.env.IPINFO_TOKEN || process.env.IPINFO_API_TOKEN || "";

        const attempts: Array<() => Promise<GeoLocation | null>> = [];
        if (provider === "ipinfo" && token) {
            attempts.push(() => lookupWithIpInfo(clean, token));
        } else if (provider === "ipapi") {
            attempts.push(() => lookupWithIpApi(clean));
        }
        // ipwho.is is the default and the fallback: HTTPS and no key required.
        attempts.push(() => lookupWithIpWhoIs(clean));

        let result: GeoLocation | null = null;
        for (const attempt of attempts) {
            try {
                result = await attempt();
                if (result) break;
            } catch (e) {
                console.warn(`[geoip] lookup failed for ${clean}:`, (e as Error)?.message || e);
            }
        }

        cache.set(clean, { at: Date.now(), value: result });
        return result;
    })().finally(() => {
        inFlight.delete(clean);
    });

    inFlight.set(clean, request);
    return request;
}

export function clearGeoIpCache(): void {
    cache.clear();
}
