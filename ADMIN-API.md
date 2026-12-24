# CrateHost panel administration

## Server environment

Copy [example.env](./example.env) to .env for the complete configuration. Set these values in the server environment. Restart the app after changes. Leave the automation key and actor ID unset to use only administrator sessions. Use a high-entropy random key of at least 32 characters and an active ADMIN or SUPER_ADMIN account ID from MongoDB. Keep these values out of browser code and version control.

~~~dotenv
NEXTAUTH_URL=https://panel.example.com
NEXTAUTH_SECRET=
MONGODB_URI=
PANEL_ADMIN_API_KEY=
PANEL_ADMIN_USER_ID=
SMTP_HOST=
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
SMTP_FROM=
SMTP_FROM_NAME=CrateHost
VIRTFUSION_API_URL=https://vm1.example.com/api
VIRTFUSION_API_TOKEN=
VISIHOST_API_URL=https://vm2.example.com:4083
VISIHOST_API_KEY=
VISIHOST_API_PASS=
ATEEX_API_URL=https://vps.ateex.cloud:4083
ATEEX_API_KEY=
ATEEX_API_PASS=
~~~

Use port 587 with STARTTLS or port 465 with implicit TLS. Check SMTP on the admin overview verifies the connection and authentication without sending a message. SMTP acceptance cannot verify inbox delivery. Use the mail logs for delivery attempts.

VM1 uses the existing VirtFusion end-user interface. VM2 and VM3 require separate Virtualizor end-user credentials. Optional VISIHOST_VPS_IDS and ATEEX_VPS_IDS accept comma-separated numeric IDs for restricted catalogs. VM3 stores IDs with a c: prefix internally. Existing VM2 rows remain VM2. If the old VM2 fallback was pointed at Ateex, reconcile those records before enabling controls. The legacy global index still prevents VM1 and VM2 from sharing a numeric ID.

## HTTP requests

Use HTTPS and send these headers from a trusted backend. The panel also accepts an authenticated administrator session.

~~~http
Authorization: Bearer <PANEL_ADMIN_API_KEY>
Content-Type: application/json
~~~

| Method | Path | Result |
| --- | --- | --- |
| GET | /api/admin/inventory | Registered servers, owners and account IDs from the database |
| GET | /api/admin/users | Accounts and server counts |
| POST | /api/admin/users | Create a client and send setup or login instructions |
| POST | /api/admin/users/{id}/invite | Replace an active client's setup link, up to three attempts per hour |
| POST | /api/admin/assign | Assign or transfer one server |
| POST | /api/admin/smtp | Verify SMTP using an admin browser session |

### Create a client

~~~json
{"name":"Example Customer","email":"customer@example.com"}
~~~

A successful response has status 201 and includes id, emailed and setupRequired. If emailed is false the user already exists. Check the SMTP settings and request a replacement link. A duplicate email returns 409. An optional password of 8 to 72 characters sends sign-in instructions without emailing the password. API keys can create client accounts only.

A setup link expires after one hour. The account and its assignments remain. Use Forgot password on /login or visit /forgot-password to receive another one-hour link. The latest link replaces previous links. After setting the password, sign in with the same email and complete any configured second factor.

### Assign or transfer

Use the local server ID from inventory and the account ID returned by user creation.

~~~json
{"serverId":"<local server ID>","userId":"<account ID>","expectedOwnerId":null,"notify":true}
~~~

Set expectedOwnerId to null for an unassigned server or to the previous account ID for a transfer. If omitted, an existing assignment can be replaced. A mismatch returns 409. The previous owner loses panel access. This operation does not rotate guest credentials or wipe disks.

Alternatively, specify providerType and providerServerId instead of serverId. The panel can import a missing record from the provider. Use provider_a for VM1, provider_b for VM2, provider_c for VM3. For manual servers use their local IDs.

~~~json
{"providerType":"provider_c","providerServerId":"71","userId":"<account ID>","expectedOwnerId":null,"notify":true}
~~~

A successful result returns assigned, transferred or unchanged. An unchanged assignment skips email. A notification failure leaves the assignment intact.

## Verification

Run npm ci, npx tsx --test scripts/provider-tests.ts and npm run build. Provider tests use mocked transport. Check the deployment with a designated test customer and VPS before production changes. MongoDB replica sets support transactional assignment history. Standalone MongoDB uses ordered writes without rollback.

The optional integration test uses an ephemeral MongoDB replica set and a loopback SMTP server. Run the following from the repository in PowerShell with OpenSSL available. The test creates disposable local credentials under the temporary directory and uses synthetic accounts. The first run may download a MongoDB test binary.

~~~powershell
$testDir = New-Item -ItemType Directory -Path (Join-Path $env:TEMP ([guid]::NewGuid().ToString()))
npm install --prefix $testDir.FullName --no-save mongodb-memory-server-core@10 smtp-server
$env:NODE_PATH = Join-Path $testDir.FullName 'node_modules'
$env:NODE_EXTRA_CA_CERTS = Join-Path $testDir.FullName 'smtp.crt'
$env:TEST_SMTP_KEY = Join-Path $testDir.FullName 'smtp.key'
openssl req -x509 -newkey rsa:2048 -nodes -keyout $env:TEST_SMTP_KEY -out $env:NODE_EXTRA_CA_CERTS -days 1 -subj '/CN=localhost' -addext 'subjectAltName=DNS:localhost,IP:127.0.0.1'
npx tsx scripts/admin-integration.cjs
~~~

## Server inventory and removal

A long-running production Node process starts a sync shortly after startup and checks VM1, VM2 and VM3 every 10 minutes. Set `PANEL_AUTO_SYNC=false` for short-lived hosts and schedule `POST /api/cron/sync` every 10 minutes with `Authorization: Bearer <CRON_SECRET>`. Use a unique secret. A shared MongoDB lease prevents overlapping jobs.

A complete inventory must omit the server and a detail request must explicitly confirm its absence. Timeouts, access errors and incomplete responses do not count. The first confirmed miss blocks server controls. Three spaced misses move the record to **Admin → Removed Servers** at `/admin/removed-servers`. Check the sync results for provider errors if a record remains visible.

The panel can automatically restore an archived server with a matching recorded UUID. Without a recorded UUID, verify the original IP and hostname before approving a restore. Conflicting identities stay isolated for review. Admins can recheck records or delete confirmed missing entries early. After 30 days the next confirmed absence permits automatic cleanup of the local record and associated panel data. Cleanup never sends a VPS deletion request to a provider.

Run `npx tsx scripts/reconcile-integration.cjs` with the temporary NODE_PATH above to test inventory changes against synthetic provider responses and a disposable database.
