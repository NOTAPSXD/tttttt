"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import { useSession, signOut } from "next-auth/react";
import {
    Loader2,
    Lock,
    Shield,
    Key,
    Tag,
    Hash,
    ShieldCheck,
    QrCode,
    Copy,
    Check,
    CreditCard,
    AlertCircle,
    CheckCircle2,
    Monitor,
    LogOut,
} from "lucide-react";
import QRCode from "qrcode";
import { toast } from "sonner";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/app/components/ui/card";
import { Button } from "@/app/components/ui/button";
import { Badge, StatusBadge } from "@/app/components/ui/badge";

const inputBaseClass =
    "h-9 w-full rounded-sm border border-border bg-surface-sunken px-3 text-[13px] text-foreground placeholder:text-subtle-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/20";

export default function ClientSettingsPage() {
    const { data: session } = useSession();
    const user = session?.user;

    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState("");
    const [successMsg, setSuccessMsg] = useState("");

    const handleChangePassword = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg("");
        setSuccessMsg("");

        if (newPassword !== confirmPassword) {
            setErrorMsg("New passwords do not match.");
            return;
        }
        if (newPassword.length < 8) {
            setErrorMsg("Password must be at least 8 characters.");
            return;
        }

        setLoading(true);
        try {
            await axios.post("/api/user/change-password", {
                currentPassword,
                newPassword,
            });
            setSuccessMsg("Password updated successfully. Logging out...");
            toast.success("Password updated successfully");
            setTimeout(() => {
                signOut({ callbackUrl: "/login" });
            }, 1500);
        } catch (error: any) {
            setErrorMsg(error.response?.data?.error || "Failed to update password");
            toast.error("Failed to update password");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="mx-auto max-w-5xl space-y-6 pb-20 md:pb-10">
            {/* Page Header */}
            <div className="border-b border-border pb-4">
                <div className="flex items-center gap-2.5">
                    <Shield className="h-5 w-5 text-primary" aria-hidden="true" />
                    <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                        Account Settings
                    </h1>
                </div>
                <p className="mt-1 text-[13px] text-muted-foreground">
                    Manage your account security, credentials, and authentication preferences.
                </p>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                {/* Left Column: Profile & Billing */}
                <div className="space-y-6 md:col-span-1">
                    <Card>
                        <CardContent className="p-5">
                            <div className="flex flex-col items-center text-center">
                                <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full border border-border bg-surface-sunken text-xl font-semibold text-foreground">
                                    {user?.name?.[0]?.toUpperCase() || "U"}
                                </div>
                                <h2 className="text-sm font-semibold tracking-tight text-foreground">
                                    {user?.name || "Client"}
                                </h2>
                                <p className="mt-0.5 text-xs text-muted-foreground">{user?.email || "—"}</p>

                                <div className="mt-5 w-full space-y-2.5 border-t border-border pt-4 text-left">
                                    <div className="flex items-center justify-between text-xs">
                                        <span className="flex items-center gap-1.5 font-medium text-muted-foreground">
                                            <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                                            Role
                                        </span>
                                        <Badge variant="primary" className="uppercase">
                                            {user?.role || "CLIENT"}
                                        </Badge>
                                    </div>
                                    <div className="flex items-center justify-between text-xs">
                                        <span className="flex items-center gap-1.5 font-medium text-muted-foreground">
                                            <Hash className="h-3.5 w-3.5" aria-hidden="true" />
                                            User ID
                                        </span>
                                        <span className="select-all rounded-sm border border-border bg-surface-sunken px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                                            {user?.id ? `${user.id.substring(0, 10)}…` : "—"}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Billing placeholder per backend verification rule */}
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <CreditCard className="h-4 w-4 text-primary" aria-hidden="true" />
                                Billing &amp; Invoices
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3">
                            <p className="text-xs leading-relaxed text-muted-foreground">
                                Automated invoice generation and payment gateway methods are currently managed via support.
                            </p>
                            <Badge variant="default">Backend integration pending</Badge>
                        </CardContent>
                    </Card>
                </div>

                {/* Right Column: Security, 2FA, Sessions */}
                <div className="space-y-6 md:col-span-2">
                    {/* Password Change Card */}
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Lock className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                                Change Password
                            </CardTitle>
                            <CardDescription>
                                Update your credentials. You will be signed out of active web sessions upon saving.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            {errorMsg && (
                                <div
                                    className="mb-4 flex items-center gap-2 rounded-sm border border-status-stopped/25 bg-status-stopped-bg p-3 text-xs text-status-stopped"
                                    role="alert"
                                >
                                    <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                                    <span>{errorMsg}</span>
                                </div>
                            )}

                            {successMsg && (
                                <div
                                    className="mb-4 flex items-center gap-2 rounded-sm border border-status-running/25 bg-status-running-bg p-3 text-xs text-status-running"
                                    role="status"
                                >
                                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                                    <span>{successMsg}</span>
                                </div>
                            )}

                            <form onSubmit={handleChangePassword} className="space-y-4">
                                <div>
                                    <label
                                        htmlFor="current-password-input"
                                        className="mb-1.5 block text-[11px] font-medium uppercase tracking-wider text-muted-foreground"
                                    >
                                        Current Password
                                    </label>
                                    <div className="relative">
                                        <Key
                                            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-subtle-foreground"
                                            aria-hidden="true"
                                        />
                                        <input
                                            id="current-password-input"
                                            type="password"
                                            className={`${inputBaseClass} pl-9`}
                                            placeholder="••••••••"
                                            value={currentPassword}
                                            onChange={(e) => setCurrentPassword(e.target.value)}
                                            required
                                            autoComplete="current-password"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <div>
                                        <label
                                            htmlFor="new-password-input"
                                            className="mb-1.5 block text-[11px] font-medium uppercase tracking-wider text-muted-foreground"
                                        >
                                            New Password
                                        </label>
                                        <div className="relative">
                                            <Key
                                                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-subtle-foreground"
                                                aria-hidden="true"
                                            />
                                            <input
                                                id="new-password-input"
                                                type="password"
                                                className={`${inputBaseClass} pl-9`}
                                                placeholder="••••••••"
                                                value={newPassword}
                                                onChange={(e) => setNewPassword(e.target.value)}
                                                required
                                                autoComplete="new-password"
                                            />
                                        </div>
                                    </div>
                                    <div>
                                        <label
                                            htmlFor="confirm-password-input"
                                            className="mb-1.5 block text-[11px] font-medium uppercase tracking-wider text-muted-foreground"
                                        >
                                            Confirm Password
                                        </label>
                                        <div className="relative">
                                            <Key
                                                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-subtle-foreground"
                                                aria-hidden="true"
                                            />
                                            <input
                                                id="confirm-password-input"
                                                type="password"
                                                className={`${inputBaseClass} pl-9`}
                                                placeholder="••••••••"
                                                value={confirmPassword}
                                                onChange={(e) => setConfirmPassword(e.target.value)}
                                                required
                                                autoComplete="new-password"
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div className="flex justify-end pt-1">
                                    <Button type="submit" variant="primary" loading={loading}>
                                        {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                                        Update Password
                                    </Button>
                                </div>
                            </form>
                        </CardContent>
                    </Card>

                    {/* Two Factor Card */}
                    <TwoFactorCard />

                    {/* Active Sessions Card */}
                    <Card>
                        <CardHeader>
                            <div className="flex items-center justify-between gap-3">
                                <CardTitle className="flex items-center gap-2">
                                    <Monitor className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                                    Active Sessions
                                </CardTitle>
                                <StatusBadge label="Current session" tone="running" pulse />
                            </div>
                            <CardDescription>
                                Review your active web authentication session and sign out when finished on shared devices.
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="flex flex-col gap-3 rounded-sm border border-border bg-surface-sunken p-3.5 sm:flex-row sm:items-center sm:justify-between">
                                <div className="min-w-0 space-y-0.5">
                                    <p className="text-[13px] font-medium text-foreground">
                                        Browser Web Session
                                    </p>
                                    <p className="truncate text-xs text-muted-foreground">
                                        Signed in as <span className="font-mono text-foreground">{user?.email || "current user"}</span>
                                    </p>
                                </div>
                                <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => signOut({ callbackUrl: "/login" })}
                                >
                                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                                    Sign out
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    );
}

function TwoFactorCard() {
    const [enabled, setEnabled] = useState(false);
    const [checking, setChecking] = useState(true);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [secret, setSecret] = useState("");
    const [otpauthUrl, setOtpauthUrl] = useState("");
    const [qrDataUrl, setQrDataUrl] = useState("");
    const [code, setCode] = useState("");
    const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
    const [copied, setCopied] = useState(false);
    const [copiedSecret, setCopiedSecret] = useState(false);

    useEffect(() => {
        axios
            .get("/api/user/2fa/setup")
            .then((res) => setEnabled(res.data?.enabled === true))
            .catch(() => {})
            .finally(() => setChecking(false));
    }, []);

    const runSetup = async () => {
        setLoading(true);
        setError("");
        try {
            const res = await axios.post("/api/user/2fa/setup");
            setSecret(res.data.secret);
            setOtpauthUrl(res.data.otpauthUrl);
            setQrDataUrl(await QRCode.toDataURL(res.data.otpauthUrl));
        } catch (e: any) {
            setError(e.response?.data?.error || "Failed to start setup");
        } finally {
            setLoading(false);
        }
    };

    const verifyAndEnable = async () => {
        setLoading(true);
        setError("");
        try {
            const res = await axios.post("/api/user/2fa/enable", { code });
            setRecoveryCodes(res.data.recoveryCodes || []);
            setEnabled(true);
            setSecret("");
            setOtpauthUrl("");
            setQrDataUrl("");
            setCode("");
            toast.success("Two-Factor Authentication enabled");
        } catch (e: any) {
            setError(e.response?.data?.error || "Verification failed");
            toast.error("Verification failed");
        } finally {
            setLoading(false);
        }
    };

    const disable = async () => {
        setLoading(true);
        setError("");
        try {
            await axios.post("/api/user/2fa/disable", { code });
            setEnabled(false);
            setRecoveryCodes(null);
            setCode("");
            toast.success("Two-Factor Authentication disabled");
        } catch (e: any) {
            setError(e.response?.data?.error || "Failed to disable 2FA");
            toast.error("Failed to disable 2FA");
        } finally {
            setLoading(false);
        }
    };

    const copyCodes = () => {
        navigator.clipboard.writeText(recoveryCodes?.join("\n") || "");
        setCopied(true);
        toast.success("Recovery codes copied");
        setTimeout(() => setCopied(false), 1500);
    };

    const copySecret = () => {
        navigator.clipboard.writeText(secret);
        setCopiedSecret(true);
        toast.success("Setup key copied");
        setTimeout(() => setCopiedSecret(false), 1500);
    };

    return (
        <Card>
            <CardHeader>
                <div className="flex items-center justify-between gap-3">
                    <CardTitle className="flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-status-running" aria-hidden="true" />
                        Two-Factor Authentication
                    </CardTitle>
                    {!checking && (
                        <StatusBadge
                            label={enabled ? "Enabled" : "Disabled"}
                            tone={enabled ? "running" : "muted"}
                        />
                    )}
                </div>
                <CardDescription>
                    Add an extra layer of defense using standard TOTP authentication applications.
                </CardDescription>
            </CardHeader>

            <CardContent>
                {checking ? (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
                        <span>Checking authentication status…</span>
                    </div>
                ) : enabled ? (
                    <div className="space-y-4">
                        <div className="flex items-center gap-2 text-[13px] font-medium text-status-running">
                            <Check className="h-4 w-4" aria-hidden="true" />
                            <span>Two-factor authentication is active</span>
                        </div>

                        {recoveryCodes && (
                            <div className="space-y-3 rounded-sm border border-border bg-surface-sunken p-4">
                                <p className="text-xs font-semibold text-foreground">
                                    Store your emergency recovery codes in a safe vault:
                                </p>
                                <div className="grid grid-cols-2 gap-2 font-mono text-[11px] text-muted-foreground sm:grid-cols-3">
                                    {recoveryCodes.map((rc, i) => (
                                        <div
                                            key={i}
                                            className="rounded-sm border border-border bg-surface px-2 py-1.5 text-center text-foreground select-all"
                                        >
                                            {rc}
                                        </div>
                                    ))}
                                </div>
                                <Button type="button" variant="secondary" size="sm" onClick={copyCodes}>
                                    {copied ? (
                                        <Check className="h-3.5 w-3.5 text-status-running" aria-hidden="true" />
                                    ) : (
                                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                    )}
                                    <span>{copied ? "Copied" : "Copy codes"}</span>
                                </Button>
                            </div>
                        )}

                        <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center">
                            <input
                                type="text"
                                placeholder="Enter 6-digit code"
                                value={code}
                                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                                className="h-9 w-44 rounded-sm border border-border bg-surface-sunken px-3 font-mono text-[13px] text-foreground placeholder:text-subtle-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/20"
                                maxLength={6}
                            />
                            <Button
                                type="button"
                                variant="danger"
                                onClick={disable}
                                disabled={loading || code.length !== 6}
                            >
                                Disable 2FA
                            </Button>
                        </div>
                    </div>
                ) : secret && qrDataUrl ? (
                    <div className="space-y-4">
                        <p className="text-xs text-muted-foreground">
                            Scan this QR code with your authenticator app, then enter the 6-digit confirmation code below:
                        </p>

                        {/* Crisp inset QR & secret well */}
                        <div className="flex flex-col gap-4 rounded-sm border border-border bg-surface-sunken p-4 sm:flex-row sm:items-center">
                            <div className="w-fit shrink-0 rounded-sm border border-border bg-white p-2.5">
                                <img src={qrDataUrl} alt="2FA QR Code" className="h-36 w-36" />
                            </div>
                            <div className="min-w-0 flex-1 space-y-2">
                                <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                                    Manual Setup Key
                                </p>
                                <div className="flex flex-wrap items-center gap-2">
                                    <code className="select-all break-all rounded-sm border border-border bg-surface px-2.5 py-1 font-mono text-xs text-foreground">
                                        {secret}
                                    </code>
                                    <Button type="button" variant="secondary" size="sm" onClick={copySecret}>
                                        {copiedSecret ? (
                                            <Check className="h-3.5 w-3.5 text-status-running" aria-hidden="true" />
                                        ) : (
                                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                        )}
                                        <span>{copiedSecret ? "Copied" : "Copy"}</span>
                                    </Button>
                                </div>
                                {otpauthUrl && (
                                    <p className="text-[11px] text-subtle-foreground">
                                        Supports Google Authenticator, 1Password, Authy, and Bitwarden.
                                    </p>
                                )}
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 pt-1">
                            <input
                                type="text"
                                placeholder="000000"
                                value={code}
                                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                                className="h-9 w-36 rounded-sm border border-border bg-surface-sunken px-3 text-center font-mono text-[13px] tracking-widest text-foreground placeholder:text-subtle-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/20"
                                maxLength={6}
                            />
                            <Button
                                type="button"
                                variant="primary"
                                onClick={verifyAndEnable}
                                disabled={loading || code.length !== 6}
                            >
                                {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                                Verify &amp; Activate
                            </Button>
                        </div>
                    </div>
                ) : (
                    <div>
                        <Button type="button" variant="primary" onClick={runSetup} disabled={loading}>
                            {loading ? (
                                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            ) : (
                                <QrCode className="h-4 w-4" aria-hidden="true" />
                            )}
                            <span>Set Up Two-Factor</span>
                        </Button>
                    </div>
                )}

                {error && (
                    <p className="mt-3 text-xs font-medium text-status-stopped" role="alert">
                        {error}
                    </p>
                )}
            </CardContent>
        </Card>
    );
}
