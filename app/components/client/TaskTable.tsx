"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Clock, ChevronDown } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { ClientTask } from "@/lib/clientserver";

interface TaskTableProps {
    tasks: ClientTask[];
    showServer?: boolean;
    limit?: number;
    title?: string;
    description?: string;
    emptyText?: string;
    collapsible?: boolean;
}

function formatRequestedDate(iso: string | null | undefined): string {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
    });
}

export function TaskTable({
    tasks,
    showServer = true,
    limit = 6,
    title = "Recently Completed Tasks",
    description,
    emptyText = "No completed tasks yet.",
    collapsible = true,
}: TaskTableProps) {
    const [expanded, setExpanded] = useState(false);
    const visibleTasks = useMemo(
        () => (expanded ? tasks : tasks.slice(0, limit)),
        [tasks, expanded, limit],
    );

    return (
        <section>
            {(title || description) && (
                <div className="mb-3">
                    {title && (
                        <h2 className="text-xl font-medium tracking-tight text-foreground">
                            {title}
                        </h2>
                    )}
                    {description && (
                        <p className="mt-1 text-xs text-muted-foreground">{description}</p>
                    )}
                </div>
            )}

            <div className="overflow-hidden rounded-lg border border-border bg-surface">
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[480px] border-collapse text-left">
                        <thead>
                            <tr className="border-b border-border text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                                <th className="px-5 py-3.5">Task</th>
                                {showServer && <th className="px-5 py-3.5">Server</th>}
                                <th className="px-5 py-3.5">Requested</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60 text-sm">
                            {visibleTasks.length === 0 && (
                                <tr>
                                    <td colSpan={showServer ? 3 : 2} className="px-5 py-10 text-center">
                                        <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface-sunken text-subtle-foreground">
                                            <Clock className="h-4 w-4" aria-hidden="true" />
                                        </div>
                                        <p className="text-xs text-muted-foreground">{emptyText}</p>
                                    </td>
                                </tr>
                            )}
                            {visibleTasks.map((task) => (
                                <tr key={task.id} className="transition-colors hover:bg-surface-hover/50">
                                    <td className="px-5 py-4 text-foreground">{task.type}</td>
                                    {showServer && (
                                        <td className="px-5 py-4">
                                            <Link
                                                href={`/client/servers/${task.serverId}`}
                                                className="text-foreground underline decoration-border-strong underline-offset-4 transition-colors hover:text-primary hover:decoration-primary"
                                            >
                                                {task.serverName}
                                            </Link>
                                        </td>
                                    )}
                                    <td className="whitespace-nowrap px-5 py-4 text-muted-foreground">
                                        {formatRequestedDate(task.requestedAt)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {collapsible && tasks.length > limit && (
                    <div className="border-t border-border bg-surface-sunken/40 p-2.5">
                        <Button variant="ghost" size="sm" className="w-full" onClick={() => setExpanded((v) => !v)}>
                            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${expanded ? "rotate-180" : ""}`} />
                            {expanded ? "Show less" : `Show all (${tasks.length - limit} more)`}
                        </Button>
                    </div>
                )}
            </div>
        </section>
    );
}

export default TaskTable;
