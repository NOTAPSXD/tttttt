import { NextRequest } from "next/server";

/**
 * F-004: Defense-in-depth CSRF verification for state-changing requests.
 * Verifies that the Origin or Referer header matches the host on mutation methods.
 */
export function validateCsrfOrigin(req: NextRequest | Request): boolean {
    const method = req.method.toUpperCase();
    if (["GET", "HEAD", "OPTIONS"].includes(method)) {
        return true;
    }

    // Requests from non-browser integrations may have no Origin. When a browser
    // supplies one, verify the entire origin even when Authorization is present.
    if (req.headers.get('sec-fetch-site') === 'cross-site') return false;
    const source = req.headers.get('origin') || req.headers.get('referer');
    if (!source) return true;
    try {
        const allowed = new URL(process.env.NEXTAUTH_URL || req.url);
        const actual = new URL(source);
        return ['https:', 'http:'].includes(allowed.protocol) && actual.origin === allowed.origin;
    } catch {
        return false;
    }
}
