/**
 * AccountCard — VirtFusion-style account summary card.
 */
"use client";

import Link from "next/link";
import { ClientAccount } from "@/lib/clientserver";

interface AccountCardProps {
    account: ClientAccount | null;
}

function formatLastLogin(iso: string | null | undefined): string {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d
        .toLocaleString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
            hour: "numeric",
            minute: "2-digit",
            hour12: true,
        })
        .toUpperCase();
}

export function AccountCard({ account }: AccountCardProps) {
    const tz =
        typeof window !== "undefined"
            ? (Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC").toUpperCase()
            : "UTC";

    return (
        <div className="rounded-lg border border-border bg-surface p-5">
            <div className="flex items-center justify-between gap-3">
                <h2 className="text-[17px] font-medium tracking-tight text-foreground">
                    Account
                </h2>
                {account?.email && (
                    <span className="max-w-[210px] truncate text-xs font-medium text-[#2b7de9] dark:text-[#3b82f6]">
                        {account.email}
                    </span>
                )}
            </div>

            <div className="mt-5 space-y-3.5">
                <div className="flex items-center justify-between gap-4">
                    <span className="text-xs text-muted-foreground">
                        Two-factor Authentication
                    </span>
                    {account?.twoFactorEnabled ? (
                        <span className="inline-flex items-center rounded bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:bg-[#0a292a] dark:text-[#14b8a6]">
                            ACTIVE
                        </span>
                    ) : (
                        <Link
                            href="/client/settings"
                            className="inline-flex items-center rounded bg-surface-sunken px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                            ENABLE 2FA
                        </Link>
                    )}
                </div>

                <div className="flex items-center justify-between gap-4">
                    <span className="text-xs text-muted-foreground">Last Login</span>
                    <span className="inline-flex items-center rounded bg-surface-sunken px-2.5 py-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground tabular-nums">
                        {formatLastLogin(account?.lastLogin)}
                    </span>
                </div>

                <div className="flex items-center justify-between gap-4">
                    <span className="text-xs text-muted-foreground">Timezone</span>
                    <span className="inline-flex items-center rounded bg-surface-sunken px-2.5 py-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                        {tz}
                    </span>
                </div>
            </div>
        </div>
    );
}

export default AccountCard;
