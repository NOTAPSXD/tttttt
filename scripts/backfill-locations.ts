/**
 * Backfill server locations from the provider record, the stored panel data,
 * or an IP geolocation lookup.
 *
 *   npx tsx scripts/backfill-locations.ts
 *   npx tsx scripts/backfill-locations.ts --force --limit=100
 *
 * `--force` re-resolves every server, ignoring the 30-day freshness window.
 * Results are persisted to Server.city / country / countryCode / region.
 */
import { backfillServerLocations } from "../lib/location";

async function main() {
    // tsx does not load Next's .env automatically. Use Node's built-in loader
    // when available (Node 20.12+); otherwise rely on the shell environment.
    try {
        (process as any).loadEnvFile?.(".env");
    } catch {
        // ignore missing/unreadable env file
    }

    const force = process.argv.includes("--force");
    const limitArg = process.argv.find((arg) => arg.startsWith("--limit="));
    const limit = limitArg ? Number(limitArg.split("=")[1]) : undefined;

    console.log(`Backfilling server locations${force ? " (force)" : ""}...`);
    const result = await backfillServerLocations({ force, limit });

    console.log(`Scanned:    ${result.scanned}`);
    console.log(`Updated:    ${result.updated}`);
    console.log(`Unresolved: ${result.unresolved}`);
    if (result.errors.length > 0) {
        console.error("Errors:");
        for (const error of result.errors) console.error(`  - ${error}`);
    }

    process.exit(result.errors.length > 0 ? 1 : 0);
}

main().catch((error) => {
    console.error("Location backfill failed:", error?.message || error);
    process.exit(1);
});
