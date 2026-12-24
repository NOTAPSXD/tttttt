"use client";

import { Suspense, useRef, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import axios from "axios";
import { ArrowLeft } from "lucide-react";
import { PasswordField, AuthButton, AuthAlert } from "@/app/components/auth";

function ResetForm() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const token = searchParams.get("token");

    const [password, setPassword] = useState("");
    const [confirm, setConfirm] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [succeeded, setSucceeded] = useState(false);

    const [expired, setExpired] = useState(false);
    const [checking, setChecking] = useState(Boolean(token));
    useEffect(() => {
        if (!token) return;
        const controller = new AbortController();
        axios.post('/api/auth/reset-password/check', {token}, {signal:controller.signal})
            .then(res => setExpired(!res.data.valid)).catch(() => {})
            .finally(() => { if (!controller.signal.aborted) setChecking(false); });
        return () => controller.abort();
    }, [token]);

    const passwordRef = useRef<HTMLInputElement>(null);
    useEffect(() => {
        passwordRef.current?.focus();
    }, [checking]);

    if (checking && token) return <p role="status" className="text-sm text-muted-foreground">Checking link…</p>;
    if (!token || (expired && !succeeded)) {
        return (
            <div>
                <AuthAlert
                    variant="error"
                    message="This link expired or was already used. Your account is still available. Request a new link using the same email."
                />
                <Link
                    href="/forgot-password"
                    className="mt-5 inline-flex h-11 w-full items-center justify-center rounded-md bg-primary px-4 text-[15px] font-medium text-primary-foreground transition-colors duration-150 hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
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
            setTimeout(() => router.replace("/login"), 3000);
        } catch (err: any) {
            const msg = err?.response?.data?.error;
            if (err?.response?.data?.code === "EXPIRED_LINK") setExpired(true);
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
                <AuthAlert variant="success" message="Password updated. Redirecting you to login…" />
                <Link
                    href="/login"
                    className="mt-5 inline-flex h-11 w-full items-center justify-center rounded-md bg-primary px-4 text-[15px] font-medium text-primary-foreground transition-colors duration-150 hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
                >
                    Login now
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

            <form onSubmit={handleSubmit} noValidate className="space-y-5">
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

                <AuthButton loading={loading}>Set new password</AuthButton>
            </form>
        </>
    );
}

export default function ResetPasswordPage() {
    return (
        <div>
            <Link
                href="/login"
                className="mb-6 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground"
            >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back to login
            </Link>

            <div className="mb-7">
                <h1 className="text-[28px] font-bold tracking-tight text-foreground leading-tight">
                    Set new password
                </h1>
                <p className="mt-1.5 text-[15px] text-muted-foreground">
                    Choose a strong password — at least 8 characters.
                </p>
            </div>

            <Suspense
                fallback={
                    <div
                        className="h-11 w-full animate-pulse rounded-md bg-surface-sunken"
                        aria-label="Loading…"
                    />
                }
            >
                <ResetForm />
            </Suspense>
        </div>
    );
}
