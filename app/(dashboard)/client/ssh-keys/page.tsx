"use client";

import { useCallback, useEffect, useState } from "react";
import {
    Check,
    Copy,
    Eye,
    FileCode2,
    KeyRound,
    Plus,
    Terminal,
    Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/app/components/ui/badge";
import { Button } from "@/app/components/ui/button";
import {
    ConfirmDialog,
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/app/components/ui/dialog";
import { Input } from "@/app/components/ui/input";
import {
    EmptyState,
    InlineErrorPanel,
    LoadingState,
} from "@/app/components/ui/primitives";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/app/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/app/components/ui/tabs";
import { cn } from "@/app/components/ui/cn";

interface SshKeyItem {
    id: string;
    name: string;
    publicKey: string;
    fingerprint: string;
    createdAt: string;
}

interface UserDataItem {
    id: string;
    name: string;
    content: string;
    description: string;
    createdAt: string;
}

const textareaClass = cn(
    "w-full min-w-0 rounded-sm border border-border-strong bg-surface-sunken px-3 py-2 font-mono text-xs leading-relaxed text-foreground shadow-xs outline-none transition-[color,box-shadow,border-color]",
    "placeholder:text-muted-foreground",
    "focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20",
    "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
);

function formatDate(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
    });
}

function keyAlgorithmLabel(publicKey: string): string {
    const first = publicKey.trim().split(/\s+/)[0] || "";
    if (first === "ssh-ed25519") return "ED25519";
    if (first === "ssh-rsa") return "RSA";
    if (first.startsWith("ecdsa-")) return "ECDSA";
    return "SSH";
}

export default function ClientSshKeysPage() {
    const [activeTab, setActiveTab] = useState<"ssh-keys" | "userdata">("ssh-keys");

    // ── SSH Keys State ───────────────────────────────────────────────────────
    const [keys, setKeys] = useState<SshKeyItem[]>([]);
    const [keysLoading, setKeysLoading] = useState(true);
    const [keysError, setKeysError] = useState<string | null>(null);

    const [addKeyOpen, setAddKeyOpen] = useState(false);
    const [keyName, setKeyName] = useState("");
    const [publicKey, setPublicKey] = useState("");
    const [keySubmitting, setKeySubmitting] = useState(false);
    const [keyFormError, setKeyFormError] = useState<string | null>(null);

    const [deleteKeyTarget, setDeleteKeyTarget] = useState<SshKeyItem | null>(null);
    const [deletingKey, setDeletingKey] = useState(false);

    // ── User Data / Cloud-Init State ─────────────────────────────────────────
    const [scripts, setScripts] = useState<UserDataItem[]>([]);
    const [scriptsLoading, setScriptsLoading] = useState(true);
    const [scriptsError, setScriptsError] = useState<string | null>(null);

    const [addScriptOpen, setAddScriptOpen] = useState(false);
    const [scriptName, setScriptName] = useState("");
    const [scriptDescription, setScriptDescription] = useState("");
    const [scriptContent, setScriptContent] = useState("");
    const [scriptSubmitting, setScriptSubmitting] = useState(false);
    const [scriptFormError, setScriptFormError] = useState<string | null>(null);

    const [previewScript, setPreviewScript] = useState<UserDataItem | null>(null);
    const [deleteScriptTarget, setDeleteScriptTarget] = useState<UserDataItem | null>(null);
    const [deletingScript, setDeletingScript] = useState(false);

    // ── Clipboard feedback ───────────────────────────────────────────────────
    const [copiedId, setCopiedId] = useState<string | null>(null);

    const handleCopy = async (text: string, tokenId: string, label: string) => {
        try {
            await navigator.clipboard.writeText(text);
            setCopiedId(tokenId);
            toast.success(`${label} copied to clipboard`);
            setTimeout(() => {
                setCopiedId((prev) => (prev === tokenId ? null : prev));
            }, 1800);
        } catch {
            toast.error("Failed to copy to clipboard");
        }
    };

    // ── Data Fetching ────────────────────────────────────────────────────────
    const fetchKeys = useCallback(async () => {
        setKeysLoading(true);
        setKeysError(null);
        try {
            const res = await fetch("/api/user/ssh-keys", { cache: "no-store" });
            const data = await res.json().catch(() => null);
            if (!res.ok) {
                throw new Error(data?.error || "Failed to load SSH keys");
            }
            setKeys(Array.isArray(data) ? data : []);
        } catch (err: any) {
            setKeysError(err?.message || "Failed to load SSH keys");
        } finally {
            setKeysLoading(false);
        }
    }, []);

    const fetchScripts = useCallback(async () => {
        setScriptsLoading(true);
        setScriptsError(null);
        try {
            const res = await fetch("/api/user/userdata", { cache: "no-store" });
            const data = await res.json().catch(() => null);
            if (!res.ok) {
                throw new Error(data?.error || "Failed to load Cloud-Init scripts");
            }
            setScripts(Array.isArray(data) ? data : []);
        } catch (err: any) {
            setScriptsError(err?.message || "Failed to load Cloud-Init scripts");
        } finally {
            setScriptsLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchKeys();
        fetchScripts();
    }, [fetchKeys, fetchScripts]);

    // ── SSH Key Handlers ─────────────────────────────────────────────────────
    const resetKeyDialog = () => {
        setKeyName("");
        setPublicKey("");
        setKeyFormError(null);
    };

    const handleCreateKey = async (e: React.FormEvent) => {
        e.preventDefault();
        setKeyFormError(null);

        if (!keyName.trim()) {
            setKeyFormError("Key name is required.");
            return;
        }
        if (!publicKey.trim()) {
            setKeyFormError("Public key is required.");
            return;
        }

        setKeySubmitting(true);
        try {
            const res = await fetch("/api/user/ssh-keys", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: keyName.trim(),
                    publicKey: publicKey.trim(),
                }),
            });
            const data = await res.json().catch(() => null);
            if (!res.ok) {
                const msg = data?.error || "Failed to add SSH key";
                setKeyFormError(msg);
                return;
            }
            setKeys((prev) => [data, ...prev]);
            toast.success(`SSH key "${data.name}" added`);
            setAddKeyOpen(false);
            resetKeyDialog();
        } catch {
            setKeyFormError("Network error while saving SSH key.");
        } finally {
            setKeySubmitting(false);
        }
    };

    const handleDeleteKey = async () => {
        if (!deleteKeyTarget) return;
        setDeletingKey(true);
        try {
            const res = await fetch(`/api/user/ssh-keys?id=${encodeURIComponent(deleteKeyTarget.id)}`, {
                method: "DELETE",
            });
            const data = await res.json().catch(() => null);
            if (!res.ok) {
                throw new Error(data?.error || "Failed to delete SSH key");
            }
            setKeys((prev) => prev.filter((k) => k.id !== deleteKeyTarget.id));
            toast.success(`SSH key "${deleteKeyTarget.name}" removed`);
            setDeleteKeyTarget(null);
        } catch (err: any) {
            toast.error(err?.message || "Failed to delete SSH key");
        } finally {
            setDeletingKey(false);
        }
    };

    // ── UserData / Cloud-Init Handlers ───────────────────────────────────────
    const resetScriptDialog = () => {
        setScriptName("");
        setScriptDescription("");
        setScriptContent("");
        setScriptFormError(null);
    };

    const handleCreateScript = async (e: React.FormEvent) => {
        e.preventDefault();
        setScriptFormError(null);

        if (!scriptName.trim()) {
            setScriptFormError("Script name is required.");
            return;
        }
        if (!scriptContent.trim()) {
            setScriptFormError("Script content is required.");
            return;
        }

        setScriptSubmitting(true);
        try {
            const res = await fetch("/api/user/userdata", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    name: scriptName.trim(),
                    description: scriptDescription.trim() || undefined,
                    content: scriptContent,
                }),
            });
            const data = await res.json().catch(() => null);
            if (!res.ok) {
                const msg = data?.error || "Failed to save Cloud-Init script";
                setScriptFormError(msg);
                return;
            }
            setScripts((prev) => [data, ...prev]);
            toast.success(`Script "${data.name}" saved`);
            setAddScriptOpen(false);
            resetScriptDialog();
        } catch {
            setScriptFormError("Network error while saving script.");
        } finally {
            setScriptSubmitting(false);
        }
    };

    const handleDeleteScript = async () => {
        if (!deleteScriptTarget) return;
        setDeletingScript(true);
        try {
            const res = await fetch(`/api/user/userdata?id=${encodeURIComponent(deleteScriptTarget.id)}`, {
                method: "DELETE",
            });
            const data = await res.json().catch(() => null);
            if (!res.ok) {
                throw new Error(data?.error || "Failed to delete script");
            }
            setScripts((prev) => prev.filter((s) => s.id !== deleteScriptTarget.id));
            if (previewScript?.id === deleteScriptTarget.id) {
                setPreviewScript(null);
            }
            toast.success(`Script "${deleteScriptTarget.name}" deleted`);
            setDeleteScriptTarget(null);
        } catch (err: any) {
            toast.error(err?.message || "Failed to delete script");
        } finally {
            setDeletingScript(false);
        }
    };

    return (
        <div className="mx-auto max-w-6xl space-y-5 pb-20 md:pb-10">
            {/* Page Header */}
            <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <div className="flex items-center gap-2.5">
                        <KeyRound className="h-5 w-5 text-primary" aria-hidden="true" />
                        <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                            SSH Keys &amp; Cloud-Init
                        </h1>
                    </div>
                    <p className="mt-1 text-[13px] text-muted-foreground">
                        Manage public SSH keys for passwordless server access and reusable Cloud-Init provisioning scripts.
                    </p>
                </div>
            </div>

            {/* Dokploy Outer / Inner Card Framing */}
            <div className="bg-sidebar p-1.5 sm:p-2.5 rounded-xl border border-border">
                <div className="rounded-xl bg-background p-4 sm:p-6">
                    <Tabs
                        value={activeTab}
                        onValueChange={(val) => setActiveTab(val as "ssh-keys" | "userdata")}
                        className="gap-5"
                    >
                        <TabsList>
                            <TabsTrigger value="ssh-keys">
                                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                                SSH Keys
                                {!keysLoading && (
                                    <Badge variant="default" className="ml-1 px-1.5 py-0 text-[10px] tabular-nums">
                                        {keys.length}
                                    </Badge>
                                )}
                            </TabsTrigger>
                            <TabsTrigger value="userdata">
                                <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                                User Data / Cloud-Init
                                {!scriptsLoading && (
                                    <Badge variant="default" className="ml-1 px-1.5 py-0 text-[10px] tabular-nums">
                                        {scripts.length}
                                    </Badge>
                                )}
                            </TabsTrigger>
                        </TabsList>

                        {/* ── Tab 1: SSH Keys ──────────────────────────────────────── */}
                        <TabsContent value="ssh-keys" className="space-y-4">
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                    <h2 className="text-sm font-semibold text-foreground">
                                        Authorized SSH Keys
                                    </h2>
                                    <p className="text-xs text-muted-foreground">
                                        Supports <code className="font-mono text-foreground">ssh-ed25519</code>,{" "}
                                        <code className="font-mono text-foreground">ssh-rsa</code>, and{" "}
                                        <code className="font-mono text-foreground">ecdsa-*</code> keys.
                                    </p>
                                </div>

                                <Dialog
                                    open={addKeyOpen}
                                    onOpenChange={(open) => {
                                        setAddKeyOpen(open);
                                        if (!open) resetKeyDialog();
                                    }}
                                >
                                    <DialogTrigger asChild>
                                        <Button variant="primary" size="sm">
                                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                            Add SSH Key
                                        </Button>
                                    </DialogTrigger>
                                    <DialogContent className="sm:max-w-lg">
                                        <DialogHeader>
                                            <DialogTitle>Add SSH Public Key</DialogTitle>
                                            <DialogDescription>
                                                Paste your public key to inject it into new or rebuilt instances.
                                            </DialogDescription>
                                        </DialogHeader>

                                        <form onSubmit={handleCreateKey} className="space-y-4">
                                            <div className="space-y-1.5">
                                                <label
                                                    htmlFor="ssh-key-name"
                                                    className="block text-xs font-medium text-foreground"
                                                >
                                                    Name
                                                </label>
                                                <Input
                                                    id="ssh-key-name"
                                                    placeholder="e.g. MacBook Pro (Work)"
                                                    value={keyName}
                                                    onChange={(e) => setKeyName(e.target.value)}
                                                    maxLength={80}
                                                    disabled={keySubmitting}
                                                    autoFocus
                                                />
                                            </div>

                                            <div className="space-y-1.5">
                                                <label
                                                    htmlFor="ssh-public-key"
                                                    className="block text-xs font-medium text-foreground"
                                                >
                                                    Public Key
                                                </label>
                                                <textarea
                                                    id="ssh-public-key"
                                                    rows={5}
                                                    placeholder="ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI... user@host"
                                                    value={publicKey}
                                                    onChange={(e) => setPublicKey(e.target.value)}
                                                    disabled={keySubmitting}
                                                    className={textareaClass}
                                                />
                                                <p className="text-[11px] text-muted-foreground">
                                                    Accepted formats: ssh-ed25519, ssh-rsa, ecdsa-sha2-nistp256/384/521.
                                                </p>
                                            </div>

                                            {keyFormError && (
                                                <div
                                                    role="alert"
                                                    className="rounded-sm border border-status-stopped/30 bg-status-stopped-bg px-3 py-2 text-xs text-status-stopped"
                                                >
                                                    {keyFormError}
                                                </div>
                                            )}

                                            <DialogFooter>
                                                <Button
                                                    type="button"
                                                    variant="secondary"
                                                    size="sm"
                                                    onClick={() => setAddKeyOpen(false)}
                                                    disabled={keySubmitting}
                                                >
                                                    Cancel
                                                </Button>
                                                <Button
                                                    type="submit"
                                                    variant="primary"
                                                    size="sm"
                                                    loading={keySubmitting}
                                                >
                                                    Save Key
                                                </Button>
                                            </DialogFooter>
                                        </form>
                                    </DialogContent>
                                </Dialog>
                            </div>

                            {keysLoading ? (
                                <LoadingState message="Loading SSH keys..." />
                            ) : keysError ? (
                                <InlineErrorPanel
                                    message={keysError}
                                    onRetry={fetchKeys}
                                />
                            ) : keys.length === 0 ? (
                                <EmptyState
                                    icon={<KeyRound className="h-5 w-5" />}
                                    title="No SSH keys added"
                                    description="Add an SSH public key to enable secure, passwordless authentication on your servers."
                                    action={
                                        <Button
                                            variant="primary"
                                            size="sm"
                                            onClick={() => setAddKeyOpen(true)}
                                        >
                                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                            Add SSH Key
                                        </Button>
                                    }
                                />
                            ) : (
                                <div className="rounded-lg border border-border bg-surface">
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>Key Name</TableHead>
                                                <TableHead>SHA256 Fingerprint</TableHead>
                                                <TableHead>Created</TableHead>
                                                <TableHead className="text-right">Actions</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {keys.map((key) => {
                                                const fpCopied = copiedId === `fp-${key.id}`;
                                                return (
                                                    <TableRow key={key.id}>
                                                        <TableCell className="font-medium">
                                                            <div className="flex items-center gap-2">
                                                                <span>{key.name}</span>
                                                                <Badge variant="outline">
                                                                    {keyAlgorithmLabel(key.publicKey)}
                                                                </Badge>
                                                            </div>
                                                        </TableCell>
                                                        <TableCell>
                                                            <div className="flex items-center gap-1.5">
                                                                <code className="rounded bg-surface-sunken px-2 py-0.5 font-mono text-xs text-muted-foreground">
                                                                    {key.fingerprint}
                                                                </code>
                                                                <Button
                                                                    type="button"
                                                                    variant="ghost"
                                                                    size="icon-sm"
                                                                    onClick={() =>
                                                                        handleCopy(
                                                                            key.fingerprint,
                                                                            `fp-${key.id}`,
                                                                            "Fingerprint",
                                                                        )
                                                                    }
                                                                    aria-label={`Copy fingerprint for ${key.name}`}
                                                                    title="Copy fingerprint"
                                                                >
                                                                    {fpCopied ? (
                                                                        <Check className="h-3.5 w-3.5 text-status-running" />
                                                                    ) : (
                                                                        <Copy className="h-3.5 w-3.5" />
                                                                    )}
                                                                </Button>
                                                            </div>
                                                        </TableCell>
                                                        <TableCell className="tabular-nums text-muted-foreground">
                                                            {formatDate(key.createdAt)}
                                                        </TableCell>
                                                        <TableCell className="text-right">
                                                            <Button
                                                                type="button"
                                                                variant="danger"
                                                                size="icon-sm"
                                                                onClick={() => setDeleteKeyTarget(key)}
                                                                aria-label={`Delete SSH key ${key.name}`}
                                                                title="Delete SSH key"
                                                            >
                                                                <Trash2 className="h-3.5 w-3.5" />
                                                            </Button>
                                                        </TableCell>
                                                    </TableRow>
                                                );
                                            })}
                                        </TableBody>
                                    </Table>
                                </div>
                            )}
                        </TabsContent>

                        {/* ── Tab 2: User Data / Cloud-Init ───────────────────────── */}
                        <TabsContent value="userdata" className="space-y-4">
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                    <h2 className="text-sm font-semibold text-foreground">
                                        Cloud-Init &amp; User Data Scripts
                                    </h2>
                                    <p className="text-xs text-muted-foreground">
                                        Reusable <code className="font-mono text-foreground">#cloud-config</code> or shell bootstrap scripts applied during instance creation.
                                    </p>
                                </div>

                                <Dialog
                                    open={addScriptOpen}
                                    onOpenChange={(open) => {
                                        setAddScriptOpen(open);
                                        if (!open) resetScriptDialog();
                                    }}
                                >
                                    <DialogTrigger asChild>
                                        <Button variant="primary" size="sm">
                                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                            New Script
                                        </Button>
                                    </DialogTrigger>
                                    <DialogContent className="sm:max-w-xl">
                                        <DialogHeader>
                                            <DialogTitle>New Cloud-Init Script</DialogTitle>
                                            <DialogDescription>
                                                Save a Cloud-Init YAML config or shell script for server provisioning.
                                            </DialogDescription>
                                        </DialogHeader>

                                        <form onSubmit={handleCreateScript} className="space-y-4">
                                            <div className="space-y-1.5">
                                                <label
                                                    htmlFor="script-name"
                                                    className="block text-xs font-medium text-foreground"
                                                >
                                                    Name
                                                </label>
                                                <Input
                                                    id="script-name"
                                                    placeholder="e.g. Docker + UFW Baseline"
                                                    value={scriptName}
                                                    onChange={(e) => setScriptName(e.target.value)}
                                                    maxLength={80}
                                                    disabled={scriptSubmitting}
                                                    autoFocus
                                                />
                                            </div>

                                            <div className="space-y-1.5">
                                                <label
                                                    htmlFor="script-description"
                                                    className="block text-xs font-medium text-foreground"
                                                >
                                                    Description{" "}
                                                    <span className="font-normal text-muted-foreground">(optional)</span>
                                                </label>
                                                <Input
                                                    id="script-description"
                                                    placeholder="Installs Docker Engine and configures firewall rules"
                                                    value={scriptDescription}
                                                    onChange={(e) => setScriptDescription(e.target.value)}
                                                    maxLength={240}
                                                    disabled={scriptSubmitting}
                                                />
                                            </div>

                                            <div className="space-y-1.5">
                                                <label
                                                    htmlFor="script-content"
                                                    className="block text-xs font-medium text-foreground"
                                                >
                                                    Cloud-Init / Script Content
                                                </label>
                                                <textarea
                                                    id="script-content"
                                                    rows={9}
                                                    placeholder={"#cloud-config\npackage_update: true\npackages:\n  - docker.io\n  - ufw"}
                                                    value={scriptContent}
                                                    onChange={(e) => setScriptContent(e.target.value)}
                                                    disabled={scriptSubmitting}
                                                    className={textareaClass}
                                                />
                                            </div>

                                            {scriptFormError && (
                                                <div
                                                    role="alert"
                                                    className="rounded-sm border border-status-stopped/30 bg-status-stopped-bg px-3 py-2 text-xs text-status-stopped"
                                                >
                                                    {scriptFormError}
                                                </div>
                                            )}

                                            <DialogFooter>
                                                <Button
                                                    type="button"
                                                    variant="secondary"
                                                    size="sm"
                                                    onClick={() => setAddScriptOpen(false)}
                                                    disabled={scriptSubmitting}
                                                >
                                                    Cancel
                                                </Button>
                                                <Button
                                                    type="submit"
                                                    variant="primary"
                                                    size="sm"
                                                    loading={scriptSubmitting}
                                                >
                                                    Save Script
                                                </Button>
                                            </DialogFooter>
                                        </form>
                                    </DialogContent>
                                </Dialog>
                            </div>

                            {scriptsLoading ? (
                                <LoadingState message="Loading Cloud-Init scripts..." />
                            ) : scriptsError ? (
                                <InlineErrorPanel
                                    message={scriptsError}
                                    onRetry={fetchScripts}
                                />
                            ) : scripts.length === 0 ? (
                                <EmptyState
                                    icon={<FileCode2 className="h-5 w-5" />}
                                    title="No Cloud-Init scripts saved"
                                    description="Create reusable cloud-config or bash bootstrap scripts to automate server setup on first boot."
                                    action={
                                        <Button
                                            variant="primary"
                                            size="sm"
                                            onClick={() => setAddScriptOpen(true)}
                                        >
                                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                            New Script
                                        </Button>
                                    }
                                />
                            ) : (
                                <div className="rounded-lg border border-border bg-surface">
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>Script Name</TableHead>
                                                <TableHead>Description</TableHead>
                                                <TableHead>Created</TableHead>
                                                <TableHead className="text-right">Actions</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {scripts.map((script) => {
                                                const scriptCopied = copiedId === `script-${script.id}`;
                                                return (
                                                    <TableRow key={script.id}>
                                                        <TableCell className="font-medium">
                                                            <div className="flex items-center gap-2">
                                                                <FileCode2
                                                                    className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                                                                    aria-hidden="true"
                                                                />
                                                                <span>{script.name}</span>
                                                            </div>
                                                        </TableCell>
                                                        <TableCell className="max-w-xs truncate text-muted-foreground">
                                                            {script.description || "—"}
                                                        </TableCell>
                                                        <TableCell className="tabular-nums text-muted-foreground">
                                                            {formatDate(script.createdAt)}
                                                        </TableCell>
                                                        <TableCell className="text-right">
                                                            <div className="inline-flex items-center justify-end gap-1.5">
                                                                <Button
                                                                    type="button"
                                                                    variant="ghost"
                                                                    size="icon-sm"
                                                                    onClick={() => setPreviewScript(script)}
                                                                    aria-label={`Preview ${script.name}`}
                                                                    title="Preview script"
                                                                >
                                                                    <Eye className="h-3.5 w-3.5" />
                                                                </Button>
                                                                <Button
                                                                    type="button"
                                                                    variant="ghost"
                                                                    size="icon-sm"
                                                                    onClick={() =>
                                                                        handleCopy(
                                                                            script.content,
                                                                            `script-${script.id}`,
                                                                            "Script content",
                                                                        )
                                                                    }
                                                                    aria-label={`Copy ${script.name}`}
                                                                    title="Copy script content"
                                                                >
                                                                    {scriptCopied ? (
                                                                        <Check className="h-3.5 w-3.5 text-status-running" />
                                                                    ) : (
                                                                        <Copy className="h-3.5 w-3.5" />
                                                                    )}
                                                                </Button>
                                                                <Button
                                                                    type="button"
                                                                    variant="danger"
                                                                    size="icon-sm"
                                                                    onClick={() => setDeleteScriptTarget(script)}
                                                                    aria-label={`Delete script ${script.name}`}
                                                                    title="Delete script"
                                                                >
                                                                    <Trash2 className="h-3.5 w-3.5" />
                                                                </Button>
                                                            </div>
                                                        </TableCell>
                                                    </TableRow>
                                                );
                                            })}
                                        </TableBody>
                                    </Table>
                                </div>
                            )}
                        </TabsContent>
                    </Tabs>
                </div>
            </div>

            {/* Preview Cloud-Init Script Modal */}
            <Dialog
                open={Boolean(previewScript)}
                onOpenChange={(open) => {
                    if (!open) setPreviewScript(null);
                }}
            >
                <DialogContent className="sm:max-w-2xl">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <FileCode2 className="h-4 w-4 text-primary" aria-hidden="true" />
                            <span>{previewScript?.name}</span>
                        </DialogTitle>
                        <DialogDescription>
                            {previewScript?.description || "Cloud-Init / User Data script"}
                        </DialogDescription>
                    </DialogHeader>

                    <div className="max-h-[60vh] overflow-auto rounded-md border border-border bg-surface-sunken p-3.5">
                        <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-foreground">
                            {previewScript?.content}
                        </pre>
                    </div>

                    <DialogFooter>
                        <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() =>
                                previewScript &&
                                handleCopy(
                                    previewScript.content,
                                    `preview-${previewScript.id}`,
                                    "Script content",
                                )
                            }
                        >
                            {previewScript && copiedId === `preview-${previewScript.id}` ? (
                                <Check className="h-3.5 w-3.5 text-status-running" />
                            ) : (
                                <Copy className="h-3.5 w-3.5" />
                            )}
                            Copy Content
                        </Button>
                        <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            onClick={() => setPreviewScript(null)}
                        >
                            Close
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Delete SSH Key Confirmation */}
            <ConfirmDialog
                open={Boolean(deleteKeyTarget)}
                title="Delete SSH Key"
                description={
                    deleteKeyTarget
                        ? `Remove "${deleteKeyTarget.name}" (${deleteKeyTarget.fingerprint}) from your account? Existing servers keep previously injected keys.`
                        : undefined
                }
                confirmLabel="Delete Key"
                danger
                loading={deletingKey}
                onConfirm={handleDeleteKey}
                onCancel={() => !deletingKey && setDeleteKeyTarget(null)}
            />

            {/* Delete Cloud-Init Script Confirmation */}
            <ConfirmDialog
                open={Boolean(deleteScriptTarget)}
                title="Delete Cloud-Init Script"
                description={
                    deleteScriptTarget
                        ? `Permanently delete "${deleteScriptTarget.name}"? This action cannot be undone.`
                        : undefined
                }
                confirmLabel="Delete Script"
                danger
                loading={deletingScript}
                onConfirm={handleDeleteScript}
                onCancel={() => !deletingScript && setDeleteScriptTarget(null)}
            />
        </div>
    );
}
