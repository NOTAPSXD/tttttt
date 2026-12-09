/**
 * Read-only VisiHost connectivity check.
 *
 *   npx tsx scripts/check-visihost.ts [vpsId]
 *
 * Verifies the API credentials, fetches one VPS and prints the normalised
 * fields the panel uses. It never performs power or password actions.
 */
import { virtualizorAdapter } from "../lib/providers/virtualizor";

async function main() {
    const id = process.argv[2] || process.env.VISIHOST_TEST_VPS_ID || "71";

    const upstream = await virtualizorAdapter.listUpstream().catch((error) => {
        console.error("listUpstream failed:", error?.message || error);
        return [];
    });

    console.log(`listUpstream: ${upstream.length} VPS`);
    for (const vps of upstream) {
        console.log(`  - svs=${vps.id} name=${vps.name} status=${vps.status} ip=${vps.ip ?? "-"}`);
    }

    const detail = await virtualizorAdapter.getUpstream(id);
    if (!detail) {
        console.error(`VPS ${id} was not returned by the API.`);
        process.exitCode = 1;
        return;
    }

    console.log(`\nsvs=${id}`);
    console.log(`  hostname: ${detail.hostname}`);
    console.log(`  state:    ${detail.state?.status}`);
    console.log(`  cpu:      ${detail.cpu}`);
    console.log(`  memory:   ${detail.memory}`);
    console.log(`  disk:     ${detail.disk}`);
    console.log(`  ip:       ${detail.ip ?? "-"}`);
    console.log(`  os:       ${detail.os}`);
    console.log(`  traffic:  ${JSON.stringify(detail.traffic)}`);

    const vnc = await virtualizorAdapter.getVNC(id);
    console.log(`  vnc:      ${vnc?.url ?? "unavailable"}`);
}

main().catch((error) => {
    console.error("VisiHost check failed:", error?.message || error);
    process.exitCode = 1;
});
