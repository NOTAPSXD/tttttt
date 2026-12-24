"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
    Cpu,
    HardDrive,
    Loader2,
    Network,
    Package,
    Plus,
    RefreshCw,
    Search,
    Trash2,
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
    ConfirmDialog,
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/app/components/ui/dialog";
import { Input } from "@/app/components/ui/input";
import { EmptyState, InlineErrorPanel } from "@/app/components/ui/primitives";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/app/components/ui/select";
import { Switch } from "@/app/components/ui/switch";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/app/components/ui/table";

type ProviderType = "provider_a" | "provider_b" | "provider_c" | "manual";

interface ComputeOffering {
    id: string;
    name: string;
    description: string;
    vcpu: number;
    ramMb: number;
    diskGb: number;
    bandwidthGb: number;
    priceMonthly: number;
    providerType: string;
    active: boolean;
    createdAt?: string;
}

const PROVIDER_LABELS: Record<string, string> = {
    provider_a: "Provider A",
    provider_b: "Provider B",
    provider_c: "Provider C",
    manual: "Manual",
    virtfusion: "VirtFusion",
    virtualizor: "Virtualizor",
};

function formatRam(ramMb: number): string {
    if (ramMb >= 1024 && ramMb % 1024 === 0) {
        return `${ramMb / 1024} GB`;
    }
    return `${ramMb} MB`;
}

function getProviderBadgeVariant(provider: string) {
    if (provider === "provider_a" || provider === "virtfusion") return "primary" as const;
    if (provider === "provider_c" || provider === "provider_b" || provider === "virtualizor") return "secondary" as const;
    return "outline" as const;
}

export default function AdminOfferingsPage() {
    const [offerings, setOfferings] = useState<ComputeOffering[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [search, setSearch] = useState("");
    const [providerFilter, setProviderFilter] = useState<string>("all");

    const [createOpen, setCreateOpen] = useState(false);
    const [creating, setCreating] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);

    const [name, setName] = useState("");
    const [description, setDescription] = useState("");
    const [vcpu, setVcpu] = useState("2");
    const [ramMb, setRamMb] = useState("4096");
    const [diskGb, setDiskGb] = useState("40");
    const [bandwidthGb, setBandwidthGb] = useState("1000");
    const [priceMonthly, setPriceMonthly] = useState("10");
    const [providerType, setProviderType] = useState<ProviderType>("provider_a");
    const [active, setActive] = useState(true);

    const [deleteTarget, setDeleteTarget] = useState<ComputeOffering | null>(null);
    const [deleting, setDeleting] = useState(false);

    const fetchOfferings = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await fetch("/api/admin/offerings", { cache: "no-store" });
            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.error || `Failed to load offerings (${res.status})`);
            }
            const data = await res.json();
            setOfferings(Array.isArray(data) ? data : []);
        } catch (err: any) {
            setError(err?.message || "Failed to load offerings");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchOfferings();
    }, [fetchOfferings]);

    const filteredOfferings = useMemo(() => {
        const q = search.trim().toLowerCase();
        return offerings.filter((o) => {
            const matchesProvider = providerFilter === "all" || o.providerType === providerFilter;
            const matchesSearch =
                !q ||
                o.name.toLowerCase().includes(q) ||
                o.description.toLowerCase().includes(q) ||
                o.providerType.toLowerCase().includes(q);
            return matchesProvider && matchesSearch;
        });
    }, [offerings, search, providerFilter]);

    const resetForm = () => {
        setName("");
        setDescription("");
        setVcpu("2");
        setRamMb("4096");
        setDiskGb("40");
        setBandwidthGb("1000");
        setPriceMonthly("10");
        setProviderType("provider_a");
        setActive(true);
        setFormError(null);
    };

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        setCreating(true);
        setFormError(null);

        try {
            const payload = {
                name: name.trim(),
                description: description.trim() || undefined,
                vcpu: Number(vcpu),
                ramMb: Number(ramMb),
                diskGb: Number(diskGb),
                bandwidthGb: Number(bandwidthGb),
                priceMonthly: Number(priceMonthly),
                providerType,
                active,
            };

            const res = await fetch("/api/admin/offerings", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                throw new Error(data.error || "Failed to create offering");
            }

            setOfferings((prev) => [...prev, data].sort((a, b) => a.priceMonthly - b.priceMonthly));
            setCreateOpen(false);
            resetForm();
        } catch (err: any) {
            setFormError(err?.message || "Failed to create offering");
        } finally {
            setCreating(false);
        }
    };

    const handleDelete = async () => {
        if (!deleteTarget) return;
        setDeleting(true);
        try {
            const res = await fetch(`/api/admin/offerings?id=${encodeURIComponent(deleteTarget.id)}`, {
                method: "DELETE",
            });
            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.error || "Failed to delete offering");
            }
            setOfferings((prev) => prev.filter((o) => o.id !== deleteTarget.id));
            setDeleteTarget(null);
        } catch (err: any) {
            setError(err?.message || "Failed to delete offering");
            setDeleteTarget(null);
        } finally {
            setDeleting(false);
        }
    };

    const activeCount = offerings.filter((o) => o.active).length;

    return (
        <div className="space-y-6 t-page-enter">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-xl font-semibold tracking-tight text-foreground">
                        Compute Offerings
                    </h1>
                    <p className="text-xs text-muted-foreground mt-0.5">
                        Manage CloudStack-style compute plans, resource profiles, and provider mappings.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" onClick={fetchOfferings} disabled={loading}>
                        <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                        Refresh
                    </Button>
                    <Button
                        variant="primary"
                        size="sm"
                        onClick={() => {
                            resetForm();
                            setCreateOpen(true);
                        }}
                    >
                        <Plus className="h-3.5 w-3.5" />
                        Create Offering
                    </Button>
                </div>
            </div>

            {error && <InlineErrorPanel message={error} onRetry={fetchOfferings} />}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Card className="p-4">
                    <div className="text-[11px] font-medium uppercase tracking-wider text-subtle-foreground">
                        Total Offerings
                    </div>
                    <div className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                        {offerings.length}
                    </div>
                </Card>
                <Card className="p-4">
                    <div className="text-[11px] font-medium uppercase tracking-wider text-subtle-foreground">
                        Active Plans
                    </div>
                    <div className="mt-1 text-2xl font-semibold tabular-nums text-status-running">
                        {activeCount}
                    </div>
                </Card>
                <Card className="p-4">
                    <div className="text-[11px] font-medium uppercase tracking-wider text-subtle-foreground">
                        Providers Configured
                    </div>
                    <div className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
                        {new Set(offerings.map((o) => o.providerType)).size}
                    </div>
                </Card>
            </div>

            <Card>
                <CardHeader className="border-b border-border pb-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <CardTitle className="text-sm">Offerings Catalog</CardTitle>
                            <CardDescription className="text-xs">
                                Compute SKUs available for provisioning and upgrades.
                            </CardDescription>
                        </div>
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                            <div className="relative w-full sm:w-56">
                                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-subtle-foreground" />
                                <Input
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Search offerings..."
                                    className="h-8 pl-8 text-xs"
                                />
                            </div>
                            <Select value={providerFilter} onValueChange={setProviderFilter}>
                                <SelectTrigger className="h-8 w-full sm:w-40 text-xs">
                                    <SelectValue placeholder="All providers" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">All Providers</SelectItem>
                                    <SelectItem value="provider_a">Provider A</SelectItem>
                                    <SelectItem value="provider_b">Provider B</SelectItem>
                                    <SelectItem value="provider_c">Provider C</SelectItem>
                                    <SelectItem value="manual">Manual</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                </CardHeader>

                <CardContent className="p-0">
                    {loading ? (
                        <div className="flex items-center justify-center gap-2 py-14 text-xs text-muted-foreground">
                            <Loader2 className="h-4 w-4 animate-spin text-primary" />
                            Loading compute offerings...
                        </div>
                    ) : filteredOfferings.length === 0 ? (
                        <div className="p-6">
                            <EmptyState
                                icon={<Package className="h-5 w-5" />}
                                title="No compute offerings"
                                description={
                                    offerings.length === 0
                                        ? "Create your first compute offering to define vCPU, RAM, disk, and pricing tiers."
                                        : "No offerings match the current search or provider filter."
                                }
                                action={
                                    offerings.length === 0 ? (
                                        <Button
                                            size="sm"
                                            variant="primary"
                                            onClick={() => {
                                                resetForm();
                                                setCreateOpen(true);
                                            }}
                                        >
                                            <Plus className="h-3.5 w-3.5" />
                                            Create Offering
                                        </Button>
                                    ) : undefined
                                }
                            />
                        </div>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Name</TableHead>
                                    <TableHead>Provider</TableHead>
                                    <TableHead className="text-right">vCPU</TableHead>
                                    <TableHead className="text-right">RAM</TableHead>
                                    <TableHead className="text-right">Disk</TableHead>
                                    <TableHead className="text-right">Bandwidth</TableHead>
                                    <TableHead className="text-right">Price / mo</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredOfferings.map((offering) => (
                                    <TableRow key={offering.id}>
                                        <TableCell>
                                            <div className="font-medium text-foreground">{offering.name}</div>
                                            {offering.description && (
                                                <div className="text-[11px] text-muted-foreground line-clamp-1 max-w-xs">
                                                    {offering.description}
                                                </div>
                                            )}
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant={getProviderBadgeVariant(offering.providerType)}>
                                                {PROVIDER_LABELS[offering.providerType] || offering.providerType}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right font-mono tabular-nums">
                                            <span className="inline-flex items-center gap-1">
                                                <Cpu className="h-3 w-3 text-subtle-foreground" />
                                                {offering.vcpu}
                                            </span>
                                        </TableCell>
                                        <TableCell className="text-right font-mono tabular-nums">
                                            {formatRam(offering.ramMb)}
                                        </TableCell>
                                        <TableCell className="text-right font-mono tabular-nums">
                                            <span className="inline-flex items-center gap-1">
                                                <HardDrive className="h-3 w-3 text-subtle-foreground" />
                                                {offering.diskGb} GB
                                            </span>
                                        </TableCell>
                                        <TableCell className="text-right font-mono tabular-nums">
                                            <span className="inline-flex items-center gap-1">
                                                <Network className="h-3 w-3 text-subtle-foreground" />
                                                {offering.bandwidthGb} GB
                                            </span>
                                        </TableCell>
                                        <TableCell className="text-right font-mono tabular-nums font-medium text-foreground">
                                            ${offering.priceMonthly.toFixed(2)}
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant={offering.active ? "running" : "default"}>
                                                {offering.active ? "Active" : "Inactive"}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                aria-label={`Delete ${offering.name}`}
                                                onClick={() => setDeleteTarget(offering)}
                                                className="h-7 w-7 text-muted-foreground hover:text-status-stopped"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </CardContent>
            </Card>

            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Create Compute Offering</DialogTitle>
                        <DialogDescription>
                            Define a compute plan with CPU, memory, storage, and provider routing.
                        </DialogDescription>
                    </DialogHeader>

                    <form onSubmit={handleCreate} className="space-y-4">
                        {formError && (
                            <div className="rounded-sm border border-status-stopped/30 bg-status-stopped-bg px-3 py-2 text-xs text-status-stopped">
                                {formError}
                            </div>
                        )}

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div className="sm:col-span-2">
                                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                                    Offering Name
                                </label>
                                <Input
                                    required
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder="e.g. Standard 2vCPU / 4GB"
                                />
                            </div>

                            <div className="sm:col-span-2">
                                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                                    Description
                                </label>
                                <Input
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                    placeholder="Optional workload summary"
                                />
                            </div>

                            <div>
                                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                                    vCPU Cores
                                </label>
                                <Input
                                    type="number"
                                    min={1}
                                    max={256}
                                    required
                                    value={vcpu}
                                    onChange={(e) => setVcpu(e.target.value)}
                                    className="font-mono tabular-nums"
                                />
                            </div>

                            <div>
                                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                                    RAM (MB)
                                </label>
                                <Input
                                    type="number"
                                    min={128}
                                    max={1048576}
                                    step={128}
                                    required
                                    value={ramMb}
                                    onChange={(e) => setRamMb(e.target.value)}
                                    className="font-mono tabular-nums"
                                />
                            </div>

                            <div>
                                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                                    Disk (GB)
                                </label>
                                <Input
                                    type="number"
                                    min={1}
                                    max={100000}
                                    required
                                    value={diskGb}
                                    onChange={(e) => setDiskGb(e.target.value)}
                                    className="font-mono tabular-nums"
                                />
                            </div>

                            <div>
                                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                                    Bandwidth (GB)
                                </label>
                                <Input
                                    type="number"
                                    min={0}
                                    max={1000000}
                                    required
                                    value={bandwidthGb}
                                    onChange={(e) => setBandwidthGb(e.target.value)}
                                    className="font-mono tabular-nums"
                                />
                            </div>

                            <div>
                                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                                    Monthly Price ($)
                                </label>
                                <Input
                                    type="number"
                                    min={0}
                                    max={100000}
                                    step="0.01"
                                    required
                                    value={priceMonthly}
                                    onChange={(e) => setPriceMonthly(e.target.value)}
                                    className="font-mono tabular-nums"
                                />
                            </div>

                            <div>
                                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                                    Provider Type
                                </label>
                                <Select
                                    value={providerType}
                                    onValueChange={(v) => setProviderType(v as ProviderType)}
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="provider_a">Provider A</SelectItem>
                                        <SelectItem value="provider_b">Provider B</SelectItem>
                                    <SelectItem value="provider_c">Provider C</SelectItem>
                                        <SelectItem value="manual">Manual</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        <div className="flex items-center justify-between rounded-sm border border-border bg-surface-sunken px-3 py-2.5">
                            <div>
                                <div className="text-xs font-medium text-foreground">Active Offering</div>
                                <div className="text-[11px] text-muted-foreground">
                                    Visible in the client offerings catalog
                                </div>
                            </div>
                            <Switch checked={active} onCheckedChange={setActive} />
                        </div>

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setCreateOpen(false)}
                            >
                                Cancel
                            </Button>
                            <Button type="submit" variant="primary" size="sm" disabled={creating}>
                                {creating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                                Create Offering
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <ConfirmDialog
                open={Boolean(deleteTarget)}
                onCancel={() => setDeleteTarget(null)}
                title="Delete Compute Offering"
                description={
                    deleteTarget
                        ? `Permanently delete "${deleteTarget.name}"? Existing servers using this profile are not affected.`
                        : ""
                }
                confirmLabel="Delete Offering"
                danger
                loading={deleting}
                onConfirm={handleDelete}
            />
        </div>
    );
}
