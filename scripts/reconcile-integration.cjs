// Run with tsx and the same disposable test dependencies as admin-integration.cjs.
const { MongoMemoryReplSet } = require("mongodb-memory-server-core");
const assert = require("node:assert/strict");
const axios = require("axios").default;
const mongoose = require("mongoose");

async function main() {
    const db = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    try {
        assert.match(db.getUri(), /^mongodb:\/\/127\.0\.0\.1:/);
        Object.assign(process.env, {
            MONGODB_URI: db.getUri(),
            GEOIP_ENABLED: "false",
            VIRTFUSION_API_URL: "https://a.invalid/api",
            VIRTFUSION_API_TOKEN: "test",
            VISIHOST_API_URL: "https://b.invalid",
            VISIHOST_API_KEY: "test",
            VISIHOST_API_PASS: "test",
            ATEEX_API_URL: "https://c.invalid",
            ATEEX_API_KEY: "test",
            ATEEX_API_PASS: "test",
        });
        const modes = { a: "up", b: "up", c: "up" };
        axios.defaults.adapter = async (config) => {
            const pool = new URL(config.baseURL).hostname[0];
            const id = pool === "b" ? "72" : "71";
            const mode = modes[pool];
            const uuid = (mode === "replaced" ? "d" : pool).repeat(32);
            const present = mode === "up" || mode === "replaced";
            let data;
            if (pool === "a") {
                const row = {
                    id,
                    name: "vm-a",
                    hostname: "a.example",
                    uuid,
                    state: { running: true },
                    cpu: "4 Cores",
                    memory: "1024 MB",
                };
                if (config.url.startsWith("/server?"))
                    data = mode === "outage" ? {} : { data: present ? [row] : [] };
                else if (!present) throw { response: { status: 404 } };
                else data = { data: row };
            } else if (config.params.act === "listvs")
                data =
                    mode === "outage"
                        ? { error: ["access denied"] }
                        : { vs: present ? { [id]: { vpsid: id } } : {} };
            else if (mode === "timeout") throw Error("offline");
            else if (!present) data = { error: ["VPS not found"] };
            else
                data = {
                    info: {
                        status: 1,
                        hostname: "vm-" + pool,
                        ip: ["192.0.2.1"],
                        vps: { vpsid: id, uuid: pool === "b" ? undefined : uuid, ram: 1024, cores: 2 },
                    },
                };
            return { data, status: 200, config, headers: {}, statusText: "OK" };
        };
        const { connectDB, User, Server } = require("../lib/db.ts");
        const { runSync } = require("../lib/sync.ts");
        const { reviewRemoved } = require("../lib/reconcile.ts");
        const { fetchClientServer, fetchClientDashboardData } = require("../lib/client-data.ts");
        const { inventory } = require("../lib/admin-inventory.ts");
        await connectDB();
        const u = await User.create({
            name: "Sample",
            email: "user@example.com",
            emailLower: "user@example.com",
        });
        const uid = String(u._id);
        const tick = async () => {
            const outcome = await runSync();
            assert.equal(outcome.ok, true, JSON.stringify(outcome));
            return outcome;
        };
        const advance = async () =>
            Server.updateMany(
                { lastMissAt: { $ne: null } },
                { $set: { lastMissAt: new Date(Date.now() - 610000) } },
            );
        const first = await tick();
        assert.equal(first.results.added, 3, JSON.stringify(first));
        await Server.updateMany({}, { $set: { ownerId: u._id } });
        const ids = (await Server.find().sort({ providerType: 1 })).map((s) => String(s._id));
        assert.ok(await fetchClientServer(ids[0], uid));
        modes.a = "missing";
        modes.b = "outage";
        modes.c = "timeout";
        await runSync({ dryRun: true });
        assert.equal(await Server.countDocuments({ missingSince: { $ne: null } }), 0);
        await tick();
        await tick();
        assert.equal((await Server.findById(ids[0])).missingChecks, 1);
        assert.equal(await Server.countDocuments({ missingSince: { $ne: null } }), 1);
        assert.equal(await fetchClientServer(ids[0], uid), null);
        const dash = await fetchClientDashboardData(uid, { forceFresh: true });
        assert.equal(dash.servers.find((s) => s.id === ids[0]).status, "VERIFYING");
        modes.b = modes.c = "missing";
        for (let i = 0; i < 3; i++) {
            await advance();
            await tick();
        }
        assert.equal(await Server.countDocuments({ providerDeletedAt: { $ne: null } }), 3);
        assert.equal((await fetchClientDashboardData(uid)).servers.length, 0);
        assert.equal((await inventory()).servers.length, 0);
        assert.equal((await reviewRemoved([ids[0]], "recheck", {}))[0].result, "absent");
        modes.a = "up";
        modes.b = "up";
        modes.c = "replaced";
        await tick();
        assert.equal((await Server.findById(ids[0])).providerDeletedAt, null);
        assert.ok((await Server.findById(ids[2])).identityReview);
        assert.equal((await reviewRemoved([ids[2]], "restore", {}))[0].result, "blocked");
        assert.equal((await reviewRemoved([ids[1]], "restore", {}))[0].result, "restore");
        modes.a = modes.b = "missing";
        for (let i = 0; i < 3; i++) {
            await advance();
            await tick();
        }
        await Server.updateOne(
            { _id: ids[0] },
            { $set: { archiveConfirmedAt: new Date(Date.now() - 31 * 86400000) } },
        );
        modes.a = "outage";
        await advance();
        await tick();
        assert.ok(await Server.findById(ids[0]));
        modes.a = "missing";
        await tick();
        assert.equal(await Server.findById(ids[0]), null);
        const cleanup = await reviewRemoved([ids[1], ids[2]], "delete", {});
        assert.deepEqual(
            cleanup.map((x) => x.result),
            ["purge", "blocked"],
        );
        assert.equal(await Server.countDocuments(), 1);
        const concurrent = await Promise.all([runSync({ scheduled: true }), runSync({ scheduled: true })]);
        assert.deepEqual(concurrent.map((r) => r.status).sort(), [200, 409]);
        console.log(
            "PASS all three catalogs, dry-run, timeout, duplicate checks, verification, archive, access, recovery, ID reuse, cleanup, scheduler lock",
        );
    } finally {
        await mongoose.disconnect();
        await db.stop();
    }
}
main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
});
