"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
    Activity,
    ChevronLeft,
    ChevronRight,
    Eye,
    Loader2,
    RefreshCw,
    Search,
} from "lucide-react";
import { Badge } from "@/app/components/ui/badge";
import { Button } from "@/app/components/ui/button";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/app/components/ui/card";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/app/components/ui/dialog";
import { Input } from "@/app/components/ui/input";
import { EmptyState, InlineErrorPanel } from "@/app/components/ui/primitives";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/app/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/app/components/ui/tabs";

type EventTypeFilter = "all" | "audit" | "login" | "sync";

interface UnifiedEvent {
    id: string;
    type: "audit" | "login" | "sync";
    action: string;
    actor: string | null;
    target: string | null;
    status: string;
    details: Record<string, unknown> | null;
    at: string;
}

interface Pagination {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
}

function getTypeBadgeVariant(type: UnifiedEvent["type"]) {
    if (type === "audit") return "primary" as const;
    if (type === "login") return "secondary" as const;
    return "pending" as const;
}

function getStatusBadgeVariant(status: string) {
    const normalized = status.toLowerCase();
    if (normalized === "ok" || normalized === "success" || normalized === "completed") {
        return "running" as const;
    }
    if (normalized === "failed" || normalized === "error") {
        return "stopped" as const;
    }
    return "default" as const;
}

export default function AdminEventsPage() {
    const [events, setEvents] = useState<UnifiedEvent[]>([]);
    const [pagination, setPagination] = useState<Pagination>({
        page: 1,
        limit: 25,
        total: 0,
        totalPages: 1,
    });
    const [typeFilter, setTypeFilter] = useState<EventTypeFilter>("all");
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [selectedEvent, setSelectedEvent] = useState<UnifiedEvent | null>(null);

    const fetchEvents = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const params = new URLSearchParams({
                type: typeFilter,
                page: String(page),
                limit: "25",
            });
            const res = await fetch(`/api/admin/events?${params.toString()}`, {
                cache: "no-store",
            });
            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.error || `Failed to load events (${res.status})`);
            }
            const data = await res.json();
            setEvents(Array.isArray(data.events) ? data.events : []);
            if (data.pagination) {
                setPagination(data.pagination);
            }
        } catch (err: any) {
            setError(err?.message || "Failed to load events");
        } finally {
            setLoading(false);
        }
    }, [typeFilter, page]);

    useEffect(() => {
        fetchEvents();
    }, [fetchEvents]);

    const handleTypeChange = (next: string) => {
        setTypeFilter(next as EventTypeFilter);
        setPage(1);
    };

    const filteredEvents = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return events;
        return events.filter((ev) => {
            return (
                ev.action.toLowerCase().includes(q) ||
                (ev.actor && ev.actor.toLowerCase().includes(q)) ||
                (ev.target && ev.target.toLowerCase().includes(q)) ||
                ev.status.toLowerCase().includes(q) ||
                ev.type.toLowerCase().includes(q)
            );
        });
    }, [events, search]);

    return (
        <div className="space-y-6 t-page-enter">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-xl font-semibold tracking-tight text-foreground">
                        Events Timeline
                    </h1>
                    <p className="text-xs text-muted-foreground mt-0.5">
                        Unified stream of admin audit logs, authentication history, and provider sync runs.
                    </p>
                </div>
                <Button variant="outline" size="sm" onClick={fetchEvents} disabled={loading}>
                    <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                    Refresh
                </Button>
            </div>

            {error && <InlineErrorPanel message={error} onRetry={fetchEvents} />}

            <Card>
                <CardHeader className="border-b border-border pb-4">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                        <div>
                            <CardTitle className="text-sm">System Activity</CardTitle>
                            <CardDescription className="text-xs">
                                <span className="tabular-nums">{pagination.total}</span> total recorded events
                            </CardDescription>
                        </div>

                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                            <Tabs value={typeFilter} onValueChange={handleTypeChange}>
                                <TabsList>
                                    <TabsTrigger value="all">All</TabsTrigger>
                                    <TabsTrigger value="audit">Audit</TabsTrigger>
                                    <TabsTrigger value="login">Login</TabsTrigger>
                                    <TabsTrigger value="sync">Sync</TabsTrigger>
                                </TabsList>
                            </Tabs>

                            <div className="relative w-full sm:w-60">
                                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-subtle-foreground" />
                                <Input
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Filter loaded events..."
                                    className="h-8 pl-8 text-xs"
                                />
                            </div>
                        </div>
                    </div>
                </CardHeader>

                <CardContent className="p-0">
                    {loading ? (
                        <div className="flex items-center justify-center gap-2 py-14 text-xs text-muted-foreground">
                            <Loader2 className="h-4 w-4 animate-spin text-primary" />
                            Loading events timeline...
                        </div>
                    ) : filteredEvents.length === 0 ? (
                        <div className="p-6">
                            <EmptyState
                                icon={<Activity className="h-5 w-5" />}
                                title="No events found"
                                description="No audit, login, or sync events match the current filter."
                            />
                        </div>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Timestamp</TableHead>
                                    <TableHead>Type</TableHead>
                                    <TableHead>Actor</TableHead>
                                    <TableHead>Action / Summary</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead className="text-right">Metadata</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredEvents.map((ev) => (
                                    <TableRow key={ev.id}>
                                        <TableCell className="whitespace-nowrap font-mono text-[11px] tabular-nums text-muted-foreground">
                                            {new Date(ev.at).toLocaleString()}
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant={getTypeBadgeVariant(ev.type)} className="uppercase">
                                                {ev.type}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-xs text-foreground">
                                            {ev.actor || <span className="text-subtle-foreground">—</span>}
                                        </TableCell>
                                        <TableCell>
                                            <div className="font-mono text-xs font-medium text-foreground">
                                                {ev.action}
                                            </div>
                                            {ev.target && (
                                                <div className="text-[11px] text-muted-foreground truncate max-w-xs">
                                                    {ev.target}
                                                </div>
                                            )}
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant={getStatusBadgeVariant(ev.status)}>
                                                {ev.status}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => setSelectedEvent(ev)}
                                                className="h-7 px-2 text-xs"
                                            >
                                                <Eye className="h-3.5 w-3.5" />
                                                Inspect
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </CardContent>

                {pagination.totalPages > 1 && (
                    <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
                        <span className="tabular-nums">
                            Page {pagination.page} of {pagination.totalPages} ({pagination.total} events)
                        </span>
                        <div className="flex items-center gap-1.5">
                            <Button
                                variant="outline"
                                size="sm"
                                disabled={page <= 1 || loading}
                                onClick={() => setPage((p) => Math.max(1, p - 1))}
                            >
                                <ChevronLeft className="h-3.5 w-3.5" />
                                Previous
                            </Button>
                            <Button
                                variant="outline"
                                size="sm"
                                disabled={page >= pagination.totalPages || loading}
                                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                            >
                                Next
                                <ChevronRight className="h-3.5 w-3.5" />
                            </Button>
                        </div>
                    </div>
                )}
            </Card>

            <Dialog
                open={Boolean(selectedEvent)}
                onOpenChange={(open) => {
                    if (!open) setSelectedEvent(null);
                }}
            >
                <DialogContent className="sm:max-w-xl">
                    <DialogHeader>
                        <DialogTitle className="font-mono text-sm">
                            {selectedEvent?.action || "Event Metadata"}
                        </DialogTitle>
                        <DialogDescription>
                            {selectedEvent
                                ? `${selectedEvent.type.toUpperCase()} · ${new Date(selectedEvent.at).toLocaleString()}`
                                : ""}
                        </DialogDescription>
                    </DialogHeader>

                    {selectedEvent && (
                        <div className="space-y-3">
                            <div className="grid grid-cols-2 gap-2 rounded-sm border border-border bg-surface-sunken p-3 text-xs">
                                <div>
                                    <div className="text-[11px] text-subtle-foreground">Actor</div>
                                    <div className="font-medium text-foreground">
                                        {selectedEvent.actor || "—"}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-[11px] text-subtle-foreground">Target</div>
                                    <div className="font-medium text-foreground">
                                        {selectedEvent.target || "—"}
                                    </div>
                                </div>
                            </div>

                            <div>
                                <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-subtle-foreground">
                                    Event Payload / Metadata
                                </div>
                                <pre className="max-h-72 overflow-auto rounded-sm border border-border bg-surface-sunken p-3 font-mono text-[11px] text-foreground">
                                    {JSON.stringify(
                                        {
                                            id: selectedEvent.id,
                                            type: selectedEvent.type,
                                            status: selectedEvent.status,
                                            details: selectedEvent.details,
                                        },
                                        null,
                                        2,
                                    )}
                                </pre>
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}
