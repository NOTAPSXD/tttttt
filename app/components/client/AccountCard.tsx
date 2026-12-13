/**
 * AccountCard — compact panel showing account details.
 */
"use client";

import Link from "next/link";
import { Mail, ShieldCheck, Clock3, Globe, CalendarDays } from "lucide-react";
import { Panel, PanelHeader, PanelTitle, StatusDot } from "@/app/components/ui/primitives";
import { ClientAccount, timeAgo, formatDate } from "@/lib/clientserver";

interface AccountCardProps {
    account: ClientAccount | null;
}

interface RowProps {
    icon: React.ReactNode;
    label: string;
    value: React.ReactNode;
}

function Row({ icon, label, value }: RowProps) {
    return (
        <div className="flex items-center justify-between gap-4 border-b border-border py-2.5 last:border-b-0">
            <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                <span aria-hidden="true" className="text-subtle-foreground">{icon}</span>
                {label}
            </span>
            <div className="truncate text-right text-xs text-foreground">
                {value}
            </div>
        </div>
    );
}

export function AccountCard({ account }: AccountCardProps) {
    const tz =
        typeof window !== "undefined"
            ? Intl.DateTimeFormat().resolvedOptions().timeZone || "-"
            : "-";

    return (
        <Panel flush>
            <PanelHeader>
                <div className="flex items-center gap-2">
                    <Mail className="h-3.5 w-3.5 text-subtle-foreground" aria-hidden="true" />
                    <PanelTitle>Account</PanelTitle>
                </div>
                {account?.email && (
                    <span className="max-w-[180px] truncate text-xs text-muted-foreground">
                        {account.email}
                    </span>
                )}
            </PanelHeader>

            <div className="px-5 pt-1 pb-2">
                <Row
                    icon={<ShieldCheck className="h-3.5 w-3.5" />}
                    label="Two-factor auth"
                    value={
                        account?.twoFactorEnabled ? (
                            <span className="inline-flex items-center gap-1.5 font-medium text-status-running">
                                <StatusDot tone="running" />
                                Enabled
                            </span>
                        ) : (
                            <Link
                                href="/client/settings"
                                className="inline-flex min-h-[28px] items-center rounded-sm border border-primary/25 bg-primary-soft px-2.5 py-1 text-[11px] font-semibold text-primary transition-colors duration-150 hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            >
                                Enable 2FA
                            </Link>
                        )
                    }
                />
                <Row
                    icon={<Clock3 className="h-3.5 w-3.5" />}
                    label="Last login"
                    value={account?.lastLogin ? timeAgo(account.lastLogin) : "-"}
                />
                <Row
                    icon={<Globe className="h-3.5 w-3.5" />}
                    label="Timezone"
                    value={
                        <span className="font-mono text-[11px] text-foreground">
                            {tz}
                        </span>
                    }
                />
                <Row
                    icon={<CalendarDays className="h-3.5 w-3.5" />}
                    label="Member since"
                    value={account?.createdAt ? formatDate(account.createdAt) : "-"}
                />
            </div>
        </Panel>
    );
}

export default AccountCard;
