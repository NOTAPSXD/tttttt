import { connectDB, Server, User } from "./db";
import { normalizeProviderType } from "./providers";

export async function inventory() {
    await connectDB();
    const [users, servers] = await Promise.all([
        User.find().select("name email suspended status").sort({ name: 1 }).lean(),
        Server.find({providerDeletedAt:null,missingSince:null})
            .select(
                "name ip providerType providerServerId ownerId suspended status renewalDate providerDeletedAt",
            )
            .sort({ updatedAt: -1 })
            .lean(),
    ]);
    return {
        users: users.map((u) => ({
            id: String(u._id),
            name: u.name,
            email: u.email,
            disabled: Boolean(u.suspended || u.status === "suspended"),
        })),
        servers: servers.map((s) => ({
            id: String(s._id),
            name: s.name,
            ip: s.ip || "",
            provider: normalizeProviderType(s.providerType),
            reference: s.providerServerId,
            ownerId: s.ownerId ? String(s.ownerId) : null,
            status: s.providerDeletedAt ? "MISSING" : s.suspended ? "SUSPENDED" : s.status || "UNKNOWN",
            renewal: s.renewalDate?.toISOString() ?? null,
        })),
    };
}
export type Inventory = Awaited<ReturnType<typeof inventory>>;
