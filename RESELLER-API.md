# CrateHost VPS Panel — API Keys & Reseller REST API (`v1`)

## Overview
- **Admin Automation Keys:** prefix `ch_admin_…` — managed at **`/admin/api-keys`**. Accepted anywhere `adminAccess()` is used (alongside legacy `PANEL_ADMIN_API_KEY`).
- **User / Reseller Keys:** prefix `ch_live_…` — managed at **`/client/api-keys`**. Scoped strictly to the owning account's servers (and optional `allowedServerIds` + `allowedIps`).
- **Storage:** Only the **SHA-256 hash** (`keyHash`) and short display prefix (`prefix`) are stored in MongoDB. Raw keys are displayed **once** on creation.
- **Session-only key management:** API keys cannot create or revoke other API keys.

## Authentication
Pass your key on every request via HTTPS:
```http
Authorization: Bearer ch_live_YOUR_KEY
```
or:
```http
x-api-key: ch_live_YOUR_KEY
```

## Key Management Endpoints (Session Auth Only)
| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/user/api-keys` | Client | List your keys, scopes, and own servers |
| `POST` | `/api/user/api-keys` | Client | Create a scoped `ch_live_…` key (max 10 active) |
| `DELETE` | `/api/user/api-keys/{id}` | Client | Revoke your key |
| `GET` | `/api/admin/api-keys` | Admin | List all keys + stats |
| `POST` | `/api/admin/api-keys` | Admin | Create `ch_admin_…` or `ch_live_…` key |
| `DELETE` | `/api/admin/api-keys/{id}` | Admin | Revoke any key |

## User / Reseller REST API (`/api/v1/*`)
| Method | Endpoint | Scope | Rate Limit | Description |
| --- | --- | --- | --- | --- |
| `GET` | `/api/v1/me` | any valid key | — | Account & key metadata |
| `GET` | `/api/v1/servers` | `servers:read` | `60/min` | List owned (and allowed) servers |
| `GET` | `/api/v1/servers/{id}` | `servers:read` | `60/min` | Server specs, location, capabilities |
| `GET` | `/api/v1/servers/{id}/stats` | `servers:stats` or `servers:read` | `30/min` | Live CPU / RAM / network telemetry |
| `POST` | `/api/v1/servers/{id}/power` | `servers:power` | `10/min` | `{ "action": "boot" \| "shutdown" \| "powerOff" \| "restart" }` |
| `POST` | `/api/v1/servers/{id}/reset-password` | `servers:password` | `3/min` | Reset root password (if supported) |

## Security Controls
- Constant-time SHA-256 hash comparison (`crypto.timingSafeEqual`).
- Per-key IP allowlist (`allowedIps`) & expiry (`expiresAt`).
- Per-key server allowlist (`allowedServerIds`) — prevents one leaked reseller key from touching other VPS instances.
- Suspended/inactive owner accounts are immediately blocked.
- All mutating API actions write to `AuditLog` with `apiKeyPrefix`, actor, and client IP.
