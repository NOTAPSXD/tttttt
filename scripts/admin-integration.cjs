const { MongoMemoryReplSet } = require("mongodb-memory-server-core");
const { SMTPServer } = require("smtp-server");
const fs = require("fs"),
    assert = require("assert/strict");
const root = require("node:path").resolve(__dirname, "..") + "/";
const mails = [];
if (!process.env.TEST_SMTP_KEY || !process.env.NODE_EXTRA_CA_CERTS)
    throw new Error("Test SMTP certificate and key required");

async function main() {
    const db = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    try {
        assert.match(db.getUri(), /^mongodb:\/\/127\.0\.0\.1:/);
        const smtp = new SMTPServer({
            secure: true,
            key: fs.readFileSync(process.env.TEST_SMTP_KEY),
            cert: fs.readFileSync(process.env.NODE_EXTRA_CA_CERTS),
            onAuth(a, s, cb) {
                cb(null, { user: "local" });
            },
            onData(stream, s, cb) {
                let mail = "";
                stream.on("data", (b) => (mail += b));
                stream.on("end", () => {
                    mails.push(mail.replace(/=\r?\n/g, "").replaceAll("=3D", "="));
                    cb(null, "OK");
                });
            },
        });
        await new Promise((resolve) => smtp.listen(0, "127.0.0.1", resolve));
        Object.assign(process.env, {
            MONGODB_URI: db.getUri(),
            NEXTAUTH_URL: "https://panel.example.com",
            SMTP_HOST: "127.0.0.1",
            SMTP_PORT: String(smtp.server.address().port),
            SMTP_SECURE: "true",
            SMTP_USER: "local@example.com",
            SMTP_PASS: "dummy",
            PANEL_ADMIN_API_KEY: "x".repeat(48),
        });
        const { connectDB, User, Server, PasswordResetToken, EmailLog } = require(root + "lib/db.ts");
        await connectDB();
        const admin = await User.create({
            role: "ADMIN",
            email: "admin@example.com",
            emailLower: "admin@example.com",
            name: "owner",
        });
        process.env.PANEL_ADMIN_USER_ID = String(admin._id);
        const route = (path) => require(root + "app/api/" + path + "/route.ts");
        const request = (data, key = process.env.PANEL_ADMIN_API_KEY) =>
            new Request("https://panel.example.com", {
                method: "POST",
                headers: { "content-type": "application/json", authorization: "Bearer " + key },
                body: JSON.stringify(data),
            });
        const post = async (path, data, status = 200) => {
            const res = await route(path).POST(request(data));
            assert.equal(res.status, status, path + " " + res.status);
            return res.json();
        };
        assert.equal(await require(root + "lib/email.ts").verifySmtp(), "connected");
        assert.equal((await route("admin/users").POST(request({}, "wrong"))).status, 403);
        const body = { name: "User", email: "one@example.com" };
        await post("admin/users", { ...body, role: "ADMIN" }, 403);
        const u = await post("admin/users", body, 201);
        assert.ok(u.emailed && u.setupRequired);
        await post("admin/users", body, 409);
        const getToken = (mail) => mail.match(/token=([a-f0-9]{64})/)[1];
        const initialToken = getToken(mails[0]);
        const resent = await route("admin/users/[id]/invite").POST(request({}), {
            params: Promise.resolve({ id: u.id }),
        });
        assert.equal(resent.status, 200);
        assert.equal((await post("auth/reset-password/check", { token: initialToken })).valid, false);
        const token = getToken(mails[1]);
        const password = "sample-1234";
        assert.ok((await post("auth/reset-password/check", { token })).valid);
        await PasswordResetToken.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
        assert.equal((await post("auth/reset-password/check", { token })).valid, false);
        await post("auth/reset-password", { token, password }, 400);
        await post("auth/forgot-password", { email: body.email });
        for (let i = 0; i < 50 && mails.length < 3; i++) await new Promise((r) => setTimeout(r, 100));
        const fresh = getToken(mails[2]);
        assert.notEqual(token, fresh);
        await post("auth/reset-password", { token: fresh, password });
        await post("auth/reset-password", { token: fresh, password }, 400);
        const provider = require(root + "lib/auth.ts").authOptions.providers.find(
            (p) => p.id === "credentials",
        );
        const verified = await provider.options.authorize({ email: body.email, password }, { headers: {} });
        assert.equal(verified.id, u.id);
        console.log("PASS SMTP, API authorization, expiry, recovery, single use and credentials login");
        const second = await post("admin/users", { ...body, email: "two@example.com", password }, 201);
        assert.ok(!second.setupRequired && second.emailed);
        const srv = await Server.create({
            providerType: "provider_c",
            providerServerId: "c:71",
            name: "server1",
        });
        const serverId = String(srv._id);
        const assign = await post("admin/assign", {
            serverId,
            userId: u.id,
            notify: true,
            expectedOwnerId: null,
        });
        assert.equal(assign.status, "assigned");
        assert.ok(assign.emailed);
        await post("admin/assign", { serverId, userId: second.id, expectedOwnerId: null }, 409);
        const transfer = await post("admin/assign", {
            providerType: "provider_c",
            providerServerId: 71,
            userId: second.id,
            expectedOwnerId: u.id,
        });
        assert.equal(transfer.status, "transferred");
        const inventory = await (await route("admin/inventory").GET(request({}))).json();
        assert.equal(inventory.servers[0].ownerId, second.id);
        assert.ok(!JSON.stringify(await EmailLog.find().lean()).includes(fresh));
        console.log(
            "PASS optional password, assignment, stale owner conflict, transfer, inventory, redaction",
        );
    } finally {
        await require(root + "node_modules/mongoose").disconnect();
        await db.stop();
    }
}
main()
    .then(() => process.exit(0))
    .catch((e) => {
        console.error(e);
        process.exit(1);
    });
