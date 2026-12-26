"use client";

import { useState } from "react";
import axios from "axios";
import { toast } from "sonner";
import { Check, Copy, Eye, EyeOff, KeyRound, RefreshCw } from "lucide-react";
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

function generateClientPassword(length = 20): string {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%^&*_-";
    const bytes = new Uint8Array(length);
    if (typeof window !== "undefined" && window.crypto?.getRandomValues) {
        window.crypto.getRandomValues(bytes);
    } else {
        for (let i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

function extractApiError(error: unknown): string {
    if (axios.isAxiosError(error)) {
        const data = error.response?.data as { error?: string } | undefined;
        if (data?.error) return data.error;
    }
    return "Root password could not be updated.";
}

interface ChangePasswordDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    serverId: string;
    serverName: string;
}

export function ChangePasswordDialog({
    open,
    onOpenChange,
    serverId,
    serverName,
}: ChangePasswordDialogProps) {
    const [mode, setMode] = useState<"auto" | "custom">("auto");
    const [customPassword, setCustomPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [doneState, setDoneState] = useState<{
        emailed?: boolean;
        password?: string | null;
    } | null>(null);
    const [copied, setCopied] = useState(false);

    const handleClose = (nextOpen: boolean) => {
        if (!nextOpen) {
            setDoneState(null);
            setCustomPassword("");
            setCopied(false);
            setShowPassword(false);
        }
        onOpenChange(nextOpen);
    };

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
        if (mode === "custom" && customPassword.trim().length < 8) {
            toast.error("Custom password must be at least 8 characters.");
            return;
        }

        setSubmitting(true);
        try {
            const payload =
                mode === "custom" ? { password: customPassword.trim() } : {};
            const { data } = await axios.post<{
                emailed?: boolean;
                expectedPassword?: string;
            }>(`/api/vps/${serverId}/reset-password`, payload);

            toast.success("Root password updated");
            setDoneState({
                emailed: Boolean(data?.emailed),
                password: data?.expectedPassword ?? (mode === "custom" ? customPassword.trim() : null),
            });
        } catch (err) {
            toast.error(extractApiError(err));
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={handleClose}>
            <DialogContent className="sm:max-w-[440px]">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <KeyRound className="h-4 w-4 text-primary" />
                        Change Root Password
                    </DialogTitle>
                    <DialogDescription>
                        Update the <code className="font-mono text-xs">root</code> password for{" "}
                        <span className="font-medium text-foreground">{serverName}</span>. A reboot may be required for changes to take effect.
                    </DialogDescription>
                </DialogHeader>

                {doneState ? (
                    <div className="space-y-4 py-1">
                        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-2.5">
                            <p className="text-sm font-medium text-emerald-300">
                                Password reset dispatched
                            </p>
                            {doneState.password ? (
                                <>
                                    <p className="text-xs text-muted-foreground">
                                        Copy and save your new root password securely:
                                    </p>
                                    <div className="flex items-center gap-2">
                                        <code className="flex-1 rounded border border-white/10 bg-black/40 px-3 py-2 font-mono text-xs text-white break-all">
                                            {doneState.password}
                                        </code>
                                        <Button
                                            type="button"
                                            variant="secondary"
                                            size="sm"
                                            onClick={() => handleCopy(doneState.password!)}
                                        >
                                            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                                        </Button>
                                    </div>
                                </>
                            ) : doneState.emailed ? (
                                <p className="text-xs text-muted-foreground">
                                    The new root password has been sent to your registered account email.
                                </p>
                            ) : (
                                <p className="text-xs text-muted-foreground">
                                    Password reset was requested with the provider. Check your registered email shortly.
                                </p>
                            )}
                        </div>
                        <DialogFooter>
                            <Button type="button" onClick={() => handleClose(false)}>
                                Done
                            </Button>
                        </DialogFooter>
                    </div>
                ) : (
                    <form onSubmit={handleSubmit} className="space-y-4">
                        {/* Mode Toggle */}
                        <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-white/10 bg-black/25 p-1">
                            <button
                                type="button"
                                onClick={() => setMode("auto")}
                                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                                    mode === "auto"
                                        ? "bg-primary/20 text-foreground"
                                        : "text-muted-foreground hover:text-foreground"
                                }`}
                            >
                                Auto-generate
                            </button>
                            <button
                                type="button"
                                onClick={() => setMode("custom")}
                                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                                    mode === "custom"
                                        ? "bg-primary/20 text-foreground"
                                        : "text-muted-foreground hover:text-foreground"
                                }`}
                            >
                                Custom password
                            </button>
                        </div>

                        {mode === "auto" ? (
                            <p className="rounded-lg border border-white/10 bg-white/[0.02] px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
                                Generates a strong random password automatically and sends it to your registered email (or displays it right here if email delivery is unavailable).
                            </p>
                        ) : (
                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                    <label className="text-xs font-medium text-muted-foreground">
                                        New Root Password (min 8 chars)
                                    </label>
                                    <div className="flex items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setCustomPassword(generateClientPassword());
                                                setShowPassword(true);
                                            }}
                                            className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                                        >
                                            <RefreshCw className="h-3 w-3" />
                                            Generate
                                        </button>
                                        {customPassword ? (
                                            <button
                                                type="button"
                                                onClick={() => handleCopy(customPassword)}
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
                                        value={customPassword}
                                        onChange={(e) => setCustomPassword(e.target.value)}
                                        placeholder="Enter new strong password"
                                        className="pr-9 font-mono text-xs"
                                        autoComplete="new-password"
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
                                <p className="text-[11px] text-muted-foreground">
                                    Note: Providers that only support server-side reset (VirtFusion) will issue an auto-generated password.
                                </p>
                            </div>
                        )}

                        <DialogFooter>
                            <Button type="button" variant="secondary" onClick={() => handleClose(false)}>
                                Cancel
                            </Button>
                            <Button type="submit" loading={submitting}>
                                Change Password
                            </Button>
                        </DialogFooter>
                    </form>
                )}
            </DialogContent>
        </Dialog>
    );
}
