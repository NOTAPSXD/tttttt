import { z } from "zod";

export { z };

export type ParsedBody<T> =
    | { ok: true; data: T }
    | { ok: false; error: string };

/**
 * Parse and validate a JSON request body against a zod schema.
 * Returns a discriminated result; callers map `{ ok: false }` to a 400.
 */
export async function parseBody<T extends z.ZodTypeAny>(
    req: Request,
    schema: T
): Promise<{ ok: true; data: z.infer<T> } | { ok: false; error: string }> {
    let raw: unknown;
    try {
        raw = await req.json();
    } catch {
        return { ok: false, error: "Invalid JSON body." };
    }
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
        const first = parsed.error.issues[0];
        return { ok: false, error: first ? `${first.path.join(".") || "field"}: ${first.message}` : "Invalid input." };
    }
    return { ok: true, data: parsed.data };
}

// ── Shared schemas ─────────────────────────────────────────────

export const emailSchema = z
    .string({ error: "Email is required" })
    .trim()
    .toLowerCase()
    .email({ error: "Invalid email address" })
    .max(160);

/** bcrypt hard limit is 72 bytes; enforce a sane maximum + minimum. */
export const passwordSchema = z
    .string({ error: "Password is required" })
    .min(8, { error: "Password must be at least 8 characters" })
    .max(72, { error: "Password must be at most 72 characters" });

/** Six-digit TOTP / recovery code. */
export const otpSchema = z
    .string()
    .trim()
    .min(6, { error: "Code must be at least 6 characters" })
    .max(16, { error: "Invalid code" });

export const registerSchema = z.object({
    name: z.string().trim().min(2, { error: "Name is required" }).max(120),
    email: emailSchema,
    password: passwordSchema,
});

export const loginSchema = z.object({
    email: emailSchema,
    password: z.string().min(1, { error: "Password is required" }).max(72),
    otp: otpSchema.optional().or(z.literal("")),
});

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z.object({
    token: z.string().trim().min(20, { error: "Invalid token" }),
    password: passwordSchema,
});

export const changePasswordSchema = z.object({
    currentPassword: z.string().trim().min(1, { error: "Current password is required" }),
    newPassword: passwordSchema,
});

export const enableTwoFaSchema = z.object({
    code: otpSchema,
});

export const disableTwoFaSchema = z.object({
    code: otpSchema,
});

// ── Server / admin route schemas ──────────────────────────────

export const powerActionSchema = z.object({
    action: z.enum(["boot", "shutdown", "powerOff", "restart"]),
});

export const serverSettingsSchema = z.object({
    name: z.string().trim().min(1, { error: "Name is required" }).max(50, { error: "Name too long (max 50 characters)" }),
    hostname: z
        .string()
        .trim()
        .max(100, { error: "Hostname too long" })
        .optional()
        .or(z.literal("")),
});

export const renameSchema = z.object({
    name: z.string().trim().min(1, { error: "Name is required" }).max(50, { error: "Name too long (max 50 characters)" }),
});

export const adminRoleSchema = z.enum(["CLIENT", "SUPPORT", "ADMIN", "SUPER_ADMIN"]);

export const adminCreateUserSchema = z.object({
    name: z.string().trim().min(1, { error: "Name is required" }).max(120),
    email: emailSchema,
    password: passwordSchema.optional().or(z.literal("")),
    role: adminRoleSchema.optional(),
});

export const userQuotasSchema = z.object({
    maxVms: z.number().int().min(0).max(1000).nullable().optional(),
    maxVcpu: z.number().int().min(0).max(4096).nullable().optional(),
    maxRamGb: z.number().int().min(0).max(65536).nullable().optional(),
    maxDiskGb: z.number().int().min(0).max(1048576).nullable().optional(),
    maxSnapshots: z.number().int().min(0).max(1000).nullable().optional(),
});

export const adminUpdateUserSchema = z.object({
    name: z.string().trim().min(1, { error: "Name is required" }).max(120),
    email: emailSchema,
    role: adminRoleSchema.optional(),
    quotas: userQuotasSchema.optional(),
});

export const setPasswordSchema = z.object({
    password: passwordSchema,
});

export const sendMailSchema = z.object({
    recipient: z.string().trim().optional().or(z.literal("")),
    recipients: z.array(z.string().trim()).optional(),
    userId: z.string().trim().min(1).optional().or(z.literal("")),
    userIds: z.array(z.string().trim().min(1)).optional(),
    sendToAll: z.boolean().optional(),
    targetRole: z.string().trim().optional(),
    subject: z.string().trim().min(1, { error: "Subject is required" }).max(200),
    content: z.string().trim().min(1, { error: "Content is required" }).max(100000),
});

export const unassignSchema = z.object({
    reason: z.string().trim().max(200).optional(),
});

export const bookmarkSchema = z.object({
    bookmarked: z.boolean(),
});

const providerServerIdRef = z.union([
    z.string().trim().min(1, { error: "Invalid server id" }),
    z.number().int().nonnegative(),
]);

export const assignSchema = z.object({
    serverId: z.string().regex(/^[a-f0-9]{24}$/i).optional(),
    expectedOwnerId: z.string().regex(/^[a-f0-9]{24}$/i).nullable().optional(),
    providerServerId: providerServerIdRef.optional(),
    legacyServerId: providerServerIdRef.optional(),
    providerType: z.enum(['provider_a', 'provider_b', 'provider_c', 'manual', 'virtfusion', 'virtualizor']).optional(),
    userId: z.string().trim().min(1, { error: "A user must be selected" }),
    reason: z.string().trim().max(200).optional(),
    notify: z.boolean().optional(),
});