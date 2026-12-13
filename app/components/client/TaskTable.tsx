"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Clock, ChevronDown } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/app/components/ui/card";
import { StatusBadge } from "@/app/components/ui/badge";
import { Button } from "@/app/components/ui/button";
import { ClientTask, formatDuration, ServerTone, timeAgo } from "@/lib/clientserver";

interface TaskTableProps {
    tasks: ClientTask[];
    showServer?: boolean;
    limit?: number;
    title?: string;
    description?: string;
    emptyText?: string;
    collapsible?: boolean;
}

function taskTone(status: string): ServerTone {
    const s = status.toLowerCase();
    if (s.includes("complet") || s.includes("success") || s === "done" || s === "finished") return "success";
    if (s.includes("fail") || s.includes("error") || s.includes("cancel")) return "danger";
    if (s.includes("run") || s.includes("processing") || s.includes("in_progress")) return "info";
    if (s.includes("wait") || s.includes("pending") || s.includes("queued")) return "warning";
    return "muted";
}

export function TaskTable({
    tasks,
    showServer,
    limit = 8,
    title = "Tasks",
    description,
    emptyText = "No tasks yet. Power operations will appear here.",
    collapsible = true,
}: TaskTableProps) {
    const [expanded, setExpanded] = useState(false);
    const visibleTasks = useMemo(
        () => (expanded ? tasks : tasks.slice(0, limit)),
        [tasks, expanded, limit],
    );

    return (
        <Card className="overflow-hidden">
            {(title || description) && (
                <CardHeader className="flex-row items-center justify-between">
                    <div className="space-y-0.5">
                        <CardTitle>{title}</CardTitle>
                        {description && <CardDescription>{description}</CardDescription>}
                    </div>
                </CardHeader>
            )}

            <CardContent className="p-0">
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[520px] border-collapse text-left">
                        <thead>
                            <tr className="border-b border-border bg-surface-sunken text-[11px] font-medium uppercase tracking-wider text-subtle-foreground">
                                <th className="px-4 py-2.5">Task</th>
                                {showServer && <th className="px-4 py-2.5">Server</th>}
                                <th className="px-4 py-2.5">Requested</th>
                                <th className="px-4 py-2.5">Status</th>
                                <th className="px-4 py-2.5 text-right">Duration</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border text-[13px]">
                            {visibleTasks.length === 0 && (
                                <tr>
                                    <td colSpan={showServer ? 5 : 4} className="px-4 py-10 text-center">
                                        <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface-sunken text-subtle-foreground">
                                            <Clock className="h-4 w-4" aria-hidden="true" />
                                        </div>
                                        <p className="text-[13px] text-muted-foreground">{emptyText}</p>
                                    </td>
                                </tr>
                            )}
                            {visibleTasks.map((task) => (
                                <tr key={task.id} className="h-12 transition-colors hover:bg-surface-hover">
                                    <td className="px-4 py-3 font-medium text-foreground">{task.type}</td>
                                    {showServer && (
                                        <td className="px-4 py-3">
                                            <Link
                                                href={`/client/servers/${task.serverId}`}
                                                className="text-primary hover:underline"
                                            >
                                                {task.serverName}
                                            </Link>
                                        </td>
                                    )}
                                    <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-muted-foreground">
                                        {timeAgo(task.requestedAt)}
                                    </td>
                                    <td className="px-4 py-3">
                                        <StatusBadge label={task.status} tone={taskTone(task.status)} />
                                    </td>
                                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-muted-foreground">
                                        {formatDuration(task.durationSeconds)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {collapsible && tasks.length > limit && (
                    <div className="border-t border-border bg-surface-sunken/50 p-2.5">
                        <Button variant="ghost" size="sm" className="w-full" onClick={() => setExpanded((v) => !v)}>
                            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${expanded ? "rotate-180" : ""}`} />
                            {expanded ? "Show less" : `Show all (${tasks.length - limit} more)`}
                        </Button>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

export default TaskTable;
