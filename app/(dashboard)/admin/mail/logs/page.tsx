import { connectDB, EmailLog } from "@/lib/db";
import {
    Mail, Clock, Search, Filter, ArrowUpRight, MoreHorizontal,
    Inbox, Send
} from "lucide-react";
import { StatusBadge } from "@/app/components/ui/badge";
import { Button } from "@/app/components/ui/button";

export default async function EmailLogsPage() {
    let logs: any[] = [];
    const stats = {
        total: 0,
        success: 0,
        failed: 0,
    };

    try {
        await connectDB();
        const rawLogs = await EmailLog.find().sort({ createdAt: -1 }).limit(100).lean();
        logs = rawLogs.map((l: any) => ({ ...l, id: l._id.toString() }));

        stats.total = logs.length;
        stats.success = logs.filter((l: any) => l.status === "SENT").length;
        stats.failed = logs.filter((l: any) => l.status !== "SENT").length;
    } catch (e) {
        console.error("Failed to fetch logs", e);
    }

    const successRate = stats.total > 0 ? ((stats.success / stats.total) * 100).toFixed(0) : "0";

    return (
        <div className="min-h-screen bg-canvas text-foreground font-sans">
            <div className="max-w-[1600px] mx-auto px-4 lg:px-6 py-8 space-y-6">
                {/* 1. Page Header */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border pb-6">
                    <div>
                        <h1 className="text-xl font-semibold text-foreground tracking-tight flex items-center gap-2.5">
                            <Mail className="w-5 h-5 text-primary" />
                            Transmission Logs
                        </h1>
                        <p className="text-xs text-muted-foreground mt-1">
                            Audit trail of all system and manual email dispatch events.
                        </p>
                    </div>

                    {/* Quick Stats */}
                    <div className="flex items-center gap-3">
                        <div className="px-4 py-2.5 bg-surface border border-border rounded-md">
                            <p className="text-[11px] font-medium uppercase tracking-wider text-subtle-foreground">
                                Total Sent
                            </p>
                            <p className="text-xl font-mono font-semibold tabular-nums text-foreground mt-0.5">
                                {stats.total}
                            </p>
                        </div>
                        <div className="px-4 py-2.5 bg-surface border border-border rounded-md">
                            <p className="text-[11px] font-medium uppercase tracking-wider text-subtle-foreground">
                                Success Rate
                            </p>
                            <p className="text-xl font-mono font-semibold tabular-nums text-status-running mt-0.5">
                                {successRate}%
                            </p>
                        </div>
                    </div>
                </div>

                {/* 2. Data Table Container */}
                <div className="bg-surface border border-border rounded-md overflow-hidden">
                    {/* Compact Toolbar */}
                    <div className="flex flex-col sm:flex-row justify-between items-center gap-3 px-4 py-3 border-b border-border">
                        <div className="relative w-full sm:w-80">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-subtle-foreground" />
                            <input
                                type="text"
                                placeholder="Search recipients or subjects..."
                                className="w-full h-9 bg-surface-sunken border border-border rounded-sm pl-9 pr-3 text-xs text-foreground placeholder:text-subtle-foreground font-mono focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
                                disabled
                            />
                        </div>
                        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                            <Button variant="secondary" size="sm" type="button">
                                <Filter className="w-3.5 h-3.5" />
                                Filter
                            </Button>
                            <Button variant="secondary" size="sm" type="button">
                                <ArrowUpRight className="w-3.5 h-3.5" />
                                Export
                            </Button>
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-surface-sunken border-b border-border text-[11px] font-medium uppercase tracking-wider text-subtle-foreground">
                                    <th className="px-4 py-3">Status</th>
                                    <th className="px-4 py-3">Time</th>
                                    <th className="px-4 py-3">Recipient</th>
                                    <th className="px-4 py-3">Subject</th>
                                    <th className="px-4 py-3">Dispatcher</th>
                                    <th className="px-4 py-3 text-right">Meta</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {logs.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="px-6 py-16 text-center">
                                            <div className="flex flex-col items-center justify-center gap-2">
                                                <div className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface-sunken text-muted-foreground">
                                                    <Inbox className="w-5 h-5" />
                                                </div>
                                                <p className="text-sm font-medium text-foreground">No email logs found</p>
                                                <p className="text-xs text-muted-foreground">
                                                    Dispatched transactional and broadcast emails will appear here.
                                                </p>
                                            </div>
                                        </td>
                                    </tr>
                                ) : (
                                    logs.map((log: any) => (
                                        <tr
                                            key={log.id}
                                            className="h-12 hover:bg-surface-hover transition-colors"
                                        >
                                            {/* Status */}
                                            <td className="px-4 py-3 whitespace-nowrap">
                                                {log.status === "SENT" ? (
                                                    <StatusBadge label="Delivered" tone="running" />
                                                ) : (
                                                    <StatusBadge label="Failed" tone="stopped" />
                                                )}
                                            </td>

                                            {/* Timestamp */}
                                            <td className="px-4 py-3 whitespace-nowrap">
                                                <div className="flex items-center gap-1.5 text-muted-foreground">
                                                    <Clock className="w-3.5 h-3.5 text-subtle-foreground" />
                                                    <span className="text-xs font-mono tabular-nums">
                                                        {new Date(log.createdAt).toLocaleDateString("en-GB", {
                                                            day: "2-digit",
                                                            month: "short",
                                                            hour: "2-digit",
                                                            minute: "2-digit",
                                                        })}
                                                    </span>
                                                </div>
                                            </td>

                                            {/* Recipient */}
                                            <td className="px-4 py-3 whitespace-nowrap">
                                                <span className="text-xs font-mono text-foreground bg-surface-sunken px-2 py-0.5 rounded-sm border border-border">
                                                    {log.recipient}
                                                </span>
                                            </td>

                                            {/* Subject */}
                                            <td className="px-4 py-3 max-w-md">
                                                <div
                                                    className="truncate text-xs text-foreground font-medium"
                                                    title={log.subject}
                                                >
                                                    {log.subject}
                                                </div>
                                            </td>

                                            {/* Sent By */}
                                            <td className="px-4 py-3 whitespace-nowrap">
                                                <div className="flex items-center gap-2">
                                                    <div className="w-5 h-5 rounded-full bg-surface-sunken border border-border flex items-center justify-center">
                                                        {log.sentBy === "SYSTEM" ? (
                                                            <Send className="w-2.5 h-2.5 text-primary" />
                                                        ) : (
                                                            <span className="text-[9px] font-semibold text-muted-foreground">
                                                                U
                                                            </span>
                                                        )}
                                                    </div>
                                                    <span className="text-xs text-muted-foreground font-medium">
                                                        {log.sentBy || "SYSTEM"}
                                                    </span>
                                                </div>
                                            </td>

                                            {/* Actions */}
                                            <td className="px-4 py-3 text-right">
                                                <button
                                                    type="button"
                                                    className="p-1 rounded-sm text-subtle-foreground hover:text-foreground hover:bg-surface-sunken transition-colors"
                                                    aria-label="Log details"
                                                >
                                                    <MoreHorizontal className="w-4 h-4" />
                                                </button>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* Footer / Pagination */}
                    <div className="px-4 py-3 border-t border-border bg-surface-sunken flex justify-between items-center">
                        <p className="text-xs text-muted-foreground tabular-nums">
                            Showing last {logs.length} transactions
                        </p>
                        <div className="flex gap-2">
                            <Button variant="secondary" size="sm" disabled>
                                Previous
                            </Button>
                            <Button variant="secondary" size="sm" disabled>
                                Next
                            </Button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
