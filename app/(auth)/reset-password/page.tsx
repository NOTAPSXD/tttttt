"use client";

import { Suspense, useRef, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import axios from "axios";
import { ArrowLeft, KeyRound } from "lucide-react";
import { PasswordField, AuthButton, AuthAlert } from "@/app/components/auth";

// ── Inner form (needs useSearchParams — must be inside Suspense) ────────────

function ResetForm() {
    const searchParams = useSearchParams();
    const router       = useRouter();
    const token        = searchParams.get("token");

    const [password, setPassword]     = useState("");
    const [confirm, setConfirm]       = useState("");
    const [loading, setLoading]       = useState(false);
    const [error, setError]           = useState("");
    const [succeeded, setSucceeded]   = useState(false);

    const passwordRef = useRef<HTMLInputElement>(null);
    useEffect(() => { passwordRef.current?.focus(); }, []);

    if (!token) {
        return (
            <div>
                <AuthAlert
                    variant="error"
                    message="This reset link is invalid or has already been used. Request a new one."
                />
                <Link
                    href="/forgot-password"
                    className="mt-5 inline-flex h-9 w-full items-center justify-center rounded-sm bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors duration-150 hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                >
                    Request new link
                </Link>
            </div>
        );
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (loading) return;

        if (password !== confirm) {
            setError("Passwords don't match.");
            return;
        }
        if (password.length < 8) {
            setError("Password must be at least 8 characters.");
            return;
        }

        setLoading(true);
        setError("");

        try {
            await axios.post("/api/auth/reset-password", { token, password });
            setSucceeded(true);
            // Auto-redirect after 3 s
            setTimeout(() => router.push("/login"), 3000);
        } catch (err: any) {
            const msg = err?.response?.data?.error;
            if (err?.response?.status === 429) {
                setError(msg ?? "Too many attempts. Please wait before trying again.");
            } else {
                setError(msg ?? "This link is invalid or has expired. Please request a new one.");
            }
        } finally {
            setLoading(false);
        }
    };

    if (succeeded) {
        return (
            <div>
                <AuthAlert variant="success" message="Password updated. Redirecting you to sign in…" />
                <Link
                    href="/login"
                    className="mt-5 inline-flex h-9 w-full items-center justify-center rounded-sm bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors duration-150 hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                >
                    Sign in now
                </Link>
            </div>
        );
    }

    return (
        <>
            {error && (
                <div className="mb-5">
                    <AuthAlert variant="error" message={error} />
                </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
                <PasswordField
                    ref={passwordRef}
                    label="New password"
                    id="rp-password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    placeholder="Min. 8 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                />

                <PasswordField
                    label="Confirm password"
                    id="rp-confirm"
                    autoComplete="new-password"
                    required
                    placeholder="Repeat your password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                />

                <div className="pt-1">
                    <AuthButton loading={loading}>Set new password</AuthButton>
                </div>
            </form>
        </>
    );
}

// ── Page shell ──────────────────────────────────────────────────────────────

export default function ResetPasswordPage() {
    return (
        <div>
            <Link
                href="/login"
                className="mb-6 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground"
            >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back to sign in
            </Link>

            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-sm border border-primary/20 bg-primary-soft text-primary">
                <KeyRound className="h-5 w-5" aria-hidden="true" />
            </div>

            <div className="mb-6">
                <h1 className="text-xl font-semibold tracking-tight text-foreground">
                    Set new password
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                    Choose a strong password — at least 8 characters.
                </p>
            </div>

            <Suspense
                fallback={
                    <div
                        className="h-10 w-full animate-pulse rounded-sm bg-surface-sunken"
                        aria-label="Loading…"
                    />
                }
            >
                <ResetForm />
            </Suspense>
        </div>
    );
}
