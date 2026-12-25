/**
 * AccountCard — VirtFusion-style account summary card, rendered as a
 * machined chassis panel with the bespoke console icon set.
 */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
    ClockIcon,
    GlobeIcon,
    ShieldCheckIcon,
    UserIcon,
} from "@/app/components/icons/AdminIcons";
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
        <div className="ch-panel-depth rounded-xl p-5">
            <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                    <span className="ch-panel-icon shrink-0">
                        <UserIcon size={18} aria-hidden="true" />
                    </span>
                    <h2 className="truncate text-[17px] font-medium tracking-tight text-foreground">
                        Account
                    </h2>
                </div>
                {account?.email && (
                    <span className="ch-readout-chip max-w-[180px] shrink-0 truncate">
                        {account.email}
                    </span>
                )}
            </div>

            <div className="mt-5 space-y-3.5">
                <div className="flex items-center justify-between gap-4">
                    <span className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                        <ShieldCheckIcon size={14} className="shrink-0 text-subtle-foreground" aria-hidden="true" />
                        <span className="truncate">Two-factor Authentication</span>
                    </span>
                    {account?.twoFactorEnabled ? (
                        <span className="ch-pill ch-pill-ok">Active</span>
                    ) : (
                        <Link
                            href="/client/settings"
                            className="ch-btn-3d ch-btn-3d-sm shrink-0"
                        >
                            Enable 2FA
                        </Link>
                    )}
                </div>

                <div className="flex items-center justify-between gap-4">
                    <span className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                        <ClockIcon size={14} className="shrink-0 text-subtle-foreground" aria-hidden="true" />
                        <span className="truncate">Last Login</span>
                    </span>
                    <span className="ch-readout-chip shrink-0">
                        {formatLastLogin(account?.lastLogin)}
                    </span>
                </div>

                <div className="flex items-center justify-between gap-4">
                    <span className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                        <GlobeIcon size={14} className="shrink-0 text-subtle-foreground" aria-hidden="true" />
                        <span className="truncate">Timezone</span>
                    </span>
                    <span className="ch-readout-chip shrink-0">
                        {tz}
                    </span>
                </div>
            </div>
        </div>
    );
}

export default AccountCard;
