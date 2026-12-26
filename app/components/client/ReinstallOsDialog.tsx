"use client";

import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import {
    AlertTriangle,
    Check,
    Copy,
    Eye,
    EyeOff,
    HardDriveDownload,
    Loader2,
    RefreshCw,
    Search,
} from "lucide-react";
import { Button } from "@/app/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/app/components/ui/dialog";
import { Input } from "@/app/components/ui/input";

export interface OsTemplateOption {
    id: string;
    name: string;
    group?: string;
    version?: string;
    arch?: string;
}

const FALLBACK_OS_TEMPLATES: OsTemplateOption[] = [
    { id: "ubuntu-24.04", name: "Ubuntu 24.04 LTS", group: "Ubuntu" },
    { id: "ubuntu-22.04", name: "Ubuntu 22.04 LTS", group: "Ubuntu" },
    { id: "debian-12", name: "Debian 12 (Bookworm)", group: "Debian" },
    { id: "almalinux-9", name: "AlmaLinux 9", group: "AlmaLinux" },
    { id: "rocky-9", name: "Rocky Linux 9", group: "Rocky Linux" },
];

function generateClientPassword(length = 18): string {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%^&*_-";
    const bytes = new Uint8Array(length);
    if (typeof window !== "undefined" && window.crypto?.getRandomValues) {
        window.crypto.getRandomValues(bytes);
    } else {
        for (let i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

function inferGroup(tpl: OsTemplateOption): string {
    if (tpl.group && tpl.group.trim()) return tpl.group.trim();
    const lower = tpl.name.toLowerCase();
    if (lower.includes("ubuntu")) return "Ubuntu";
    if (lower.includes("debian")) return "Debian";
    if (lower.includes("alma")) return "AlmaLinux";
    if (lower.includes("rocky")) return "Rocky Linux";
    if (lower.includes("centos")) return "CentOS";
    if (lower.includes("windows")) return "Windows";
    return "Other";
}

function extractApiError(error: unknown): string {
    if (axios.isAxiosError(error)) {
        const data = error.response?.data as { error?: string } | undefined;
        if (data?.error) return data.error;
    }
    return "OS reinstall request could not be completed.";
}

interface ReinstallOsDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    serverId: string;
    serverName: string;
    defaultHostname?: string;
    onSuccess?: () => void;
}

export function ReinstallOsDialog({
    open,
    onOpenChange,
    serverId,
    serverName,
    defaultHostname = "",
    onSuccess,
}: ReinstallOsDialogProps) {
    const [loadingList, setLoadingList] = useState(false);
    const [templates, setTemplates] = useState<OsTemplateOption[]>([]);
    const [source, setSource] = useState<"provider" | "unavailable" | null>(null);
    const [search, setSearch] = useState("");
    const [selectedOsId, setSelectedOsId] = useState("");
    const [manualMode, setManualMode] = useState(false);
    const [hostname, setHostname] = useState(defaultHostname);
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [confirmedWipe, setConfirmedWipe] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [resultPassword, setResultPassword] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        if (!open) return;
        let cancelled = false;
        setConfirmedWipe(false);
        setResultPassword(null);
        setCopied(false);
        setHostname(defaultHostname);
        setLoadingList(true);

        axios
            .get<{ templates?: OsTemplateOption[]; source?: "provider" | "unavailable" }>(
                `/api/vps/${serverId}/os-templates`
            )
            .then(({ data }) => {
                if (cancelled) return;
                const list = Array.isArray(data?.templates) ? data.templates : [];
                if (list.length > 0) {
                    setTemplates(list);
                    setSource("provider");
                    setSelectedOsId((prev) => (list.some((t) => t.id === prev) ? prev : list[0].id));
                    setManualMode(false);
                } else {
                    setTemplates(FALLBACK_OS_TEMPLATES);
                    setSource("unavailable");
                    setSelectedOsId((prev) => prev || FALLBACK_OS_TEMPLATES[0].id);
                }
            })
            .catch(() => {
                if (cancelled) return;
                setTemplates(FALLBACK_OS_TEMPLATES);
                setSource("unavailable");
                setSelectedOsId((prev) => prev || FALLBACK_OS_TEMPLATES[0].id);
            })
            .finally(() => {
                if (!cancelled) setLoadingList(false);
            });

        return () => {
            cancelled = true;
        };
    }, [open, serverId, defaultHostname]);

    const groupedTemplates = useMemo(() => {
        const q = search.trim().toLowerCase();
        const filtered = q
            ? templates.filter(
                  (t) =>
                      t.name.toLowerCase().includes(q) ||
                      t.id.toLowerCase().includes(q) ||
                      inferGroup(t).toLowerCase().includes(q)
              )
            : templates;

        const map = new Map<string, OsTemplateOption[]>();
        for (const t of filtered) {
            const g = inferGroup(t);
            const arr = map.get(g) ?? [];
            arr.push(t);
            map.set(g, arr);
        }
        return Array.from(map.entries());
    }, [templates, search]);

    const handleCopy = async (text: string) => {
        try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            toast.success("Password copied");
            setTimeout(() => setCopied(false), 1600);
        } catch {
            toast.error("Could not copy password");
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedOsId.trim()) {
            toast.error("Select an operating system template.");
            return;
        }
        if (password.trim() && password.trim().length < 8) {
            toast.error("Root password must be at least 8 characters.");
            return;
        }
        if (!confirmedWipe) {
            toast.error("Confirm that existing disk data will be erased.");
            return;
        }

        setSubmitting(true);
        try {
            const { data } = await axios.post<{ ok?: boolean; expectedPassword?: string }>(
                `/api/vps/${serverId}/rebuild`,
                {
                    osId: selectedOsId.trim(),
                    hostname: hostname.trim() || undefined,
                    password: password.trim() || undefined,
                }
            );
            toast.success("OS reinstall initiated", {
                description: `${serverName} is being rebuilt with the selected image.`,
            });
            const returnedPass = data?.expectedPassword || (password.trim() ? password.trim() : null);
            if (returnedPass) {
                setResultPassword(returnedPass);
            } else {
                onOpenChange(false);
            }
            setPassword("");
            onSuccess?.();
        } catch (err) {
            toast.error(extractApiError(err));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[540px] max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <HardDriveDownload className="h-4 w-4 text-red-400" />
                        Reinstall Operating System
                    </DialogTitle>
                    <DialogDescription>
                        Deploy a fresh OS image onto <span className="font-medium text-foreground">{serverName}</span>. This wipes the primary disk permanently.
                    </DialogDescription>
                </DialogHeader>

                {resultPassword ? (
                    <div className="space-y-4 py-2">
                        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-2">
                            <p className="text-sm font-medium text-emerald-300">
                                Reinstall queued successfully
                            </p>
                            <p className="text-xs text-muted-foreground">
                                Save this root password now — it will be applied once the new OS finishes booting.
                            </p>
                            <div className="flex items-center gap-2 pt-1">
                                <code className="flex-1 rounded border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-white break-all">
                                    {resultPassword}
                                </code>
                                <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => handleCopy(resultPassword)}
                                >
                                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                                </Button>
                            </div>
                        </div>
                        <DialogFooter>
                            <Button type="button" onClick={() => onOpenChange(false)}>
                                Done
                            </Button>
                        </DialogFooter>
                    </div>
                ) : (
                    <form onSubmit={handleSubmit} className="space-y-4">
                        {/* OS Selector */}
                        <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                                <label className="text-xs font-medium text-muted-foreground">
                                    Operating System {source === "provider" ? `(${templates.length} live)` : ""}
                                </label>
                                <button
                                    type="button"
                                    onClick={() => setManualMode((v) => !v)}
                                    className="text-[11px] font-medium text-primary hover:underline"
                                >
                                    {manualMode ? "Choose from list" : "Enter template ID manually"}
                                </button>
                            </div>

                            {manualMode ? (
                                <Input
                                    value={selectedOsId}
                                    onChange={(e) => setSelectedOsId(e.target.value)}
                                    placeholder="e.g. 123 or ubuntu-24.04"
                                    className="font-mono text-xs"
                                />
                            ) : (
                                <>
                                    <div className="relative">
                                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                                        <Input
                                            value={search}
                                            onChange={(e) => setSearch(e.target.value)}
                                            placeholder="Search Ubuntu, Debian, AlmaLinux, Windows..."
                                            className="pl-8 text-xs"
                                        />
                                    </div>

                                    {loadingList ? (
                                        <div className="flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-black/20 py-8 text-xs text-muted-foreground">
                                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                            Loading OS templates from provider...
                                        </div>
                                    ) : (
                                        <div className="max-h-48 overflow-y-auto rounded-lg border border-white/10 bg-black/20 p-2 space-y-2.5">
                                            {groupedTemplates.length === 0 ? (
                                                <p className="py-4 text-center text-xs text-muted-foreground">
                                                    No matching OS templates.
                                                </p>
                                            ) : (
                                                groupedTemplates.map(([group, items]) => (
                                                    <div key={group} className="space-y-1">
                                                        <p className="px-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                                                            {group}
                                                        </p>
                                                        <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                                                            {items.map((tpl) => {
                                                                const active = selectedOsId === tpl.id;
                                                                return (
                                                                    <button
                                                                        key={tpl.id}
                                                                        type="button"
                                                                        onClick={() => setSelectedOsId(tpl.id)}
                                                                        className={`flex items-center justify-between rounded-md border px-2.5 py-2 text-left text-xs transition-colors ${
                                                                            active
                                                                                ? "border-primary bg-primary/15 text-foreground font-medium"
                                                                                : "border-white/10 bg-white/[0.02] text-muted-foreground hover:border-white/20 hover:text-foreground"
                                                                        }`}
                                                                    >
                                                                        <span className="truncate">{tpl.name}</span>
                                                                        {active ? (
                                                                            <Check className="ml-2 h-3.5 w-3.5 shrink-0 text-primary" />
                                                                        ) : null}
                                                                    </button>
                                                                );
                                                            })}
                                                        </div>
                                                    </div>
                                                ))
                                            )}
                                        </div>
                                    )}

                                    {source === "unavailable" && !loadingList ? (
                                        <p className="text-[11px] text-amber-400/90">
                                            Provider did not return a live template catalog — showing standard templates. Use manual ID if your provider expects a numeric OS ID.
                                        </p>
                                    ) : null}
                                </>
                            )}
                        </div>

                        {/* Hostname */}
                        <div className="space-y-1.5">
                            <label className="block text-xs font-medium text-muted-foreground">
                                Hostname (optional)
                            </label>
                            <Input
                                value={hostname}
                                onChange={(e) => setHostname(e.target.value)}
                                placeholder={defaultHostname || serverName}
                            />
                        </div>

                        {/* Root Password */}
                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                                <label className="text-xs font-medium text-muted-foreground">
                                    Root Password (optional, min 8 chars)
                                </label>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setPassword(generateClientPassword());
                                            setShowPassword(true);
                                        }}
                                        className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                                    >
                                        <RefreshCw className="h-3 w-3" />
                                        Generate
                                    </button>
                                    {password ? (
                                        <button
                                            type="button"
                                            onClick={() => handleCopy(password)}
                                            className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
                                        >
                                            <Copy className="h-3 w-3" />
                                            Copy
                                        </button>
                                    ) : null}
                                </div>
                            </div>
                            <div className="relative">
                                <Input
                                    type={showPassword ? "text" : "password"}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="Leave blank to auto-generate"
                                    className="pr-9 font-mono text-xs"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword((v) => !v)}
                                    aria-label={showPassword ? "Hide password" : "Show password"}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                                >
                                    {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                                </button>
                            </div>
                        </div>

                        {/* Destructive Data-Wipe Acknowledgement */}
                        <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-red-500/25 bg-red-500/[0.06] p-3 text-xs leading-relaxed text-red-200/90">
                            <input
                                type="checkbox"
                                checked={confirmedWipe}
                                onChange={(e) => setConfirmedWipe(e.target.checked)}
                                className="mt-0.5 h-3.5 w-3.5 rounded accent-red-500"
                            />
                            <span className="flex items-start gap-1.5">
                                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
                                I understand reinstalling will permanently erase all files, databases, and configs on the primary disk.
                            </span>
                        </label>

                        <DialogFooter>
                            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                variant="destructive"
                                loading={submitting}
                                disabled={!confirmedWipe || !selectedOsId.trim()}
                            >
                                Reinstall OS
                            </Button>
                        </DialogFooter>
                    </form>
                )}
            </DialogContent>
        </Dialog>
    );
}
