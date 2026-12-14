/**
 * AccountCard — VirtFusion-style account summary card.
 */
"use client";

import { useEffect, useState } from "react";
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
    const [tz, setTz] = useState("UTC");

    useEffect(() => {
        const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (resolved) setTz(resolved.toUpperCase());
    }, []);

    return (
        <div className="rounded-xl border border-border bg-surface p-5">
            <div className="flex items-center justify-between gap-3">
                <h2 className="text-[17px] font-medium tracking-tight text-foreground">
                    Account
                </h2>
                {account?.email && (
                    <span className="max-w-[210px] truncate text-xs font-medium text-muted-foreground">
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
                        <span className="inline-flex items-center rounded bg-status-running-bg px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-status-running">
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
