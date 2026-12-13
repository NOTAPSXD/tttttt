"use client";

import { useRef, useEffect, useState } from "react";
import Link from "next/link";
import axios from "axios";
import { ArrowLeft, MailCheck } from "lucide-react";
import { TextField, AuthButton, AuthAlert } from "@/app/components/auth";

type Status = "idle" | "loading" | "sent";

export default function ForgotPasswordPage() {
    const [email, setEmail]   = useState("");
    const [status, setStatus] = useState<Status>("idle");
    const [error, setError]   = useState("");

    const emailRef = useRef<HTMLInputElement>(null);
    useEffect(() => { emailRef.current?.focus(); }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (status === "loading") return;
        setStatus("loading");
        setError("");

        try {
            await axios.post("/api/auth/forgot-password", { email });
        } catch (err: any) {
            // Only surface rate-limit errors — everything else is silent (enumeration-safe)
            if (err?.response?.status === 429) {
                setError(err.response.data?.error ?? "Too many requests. Please wait before trying again.");
                setStatus("idle");
                return;
            }
        }
        // Always show "sent" — never confirm whether address exists
        setStatus("sent");
    };

    return (
        <div>
            <Link
                href="/login"
                className="mb-6 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground"
            >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back to sign in
            </Link>

            {status === "sent" ? (
                /* ── Success state ── */
                <div>
                    <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-sm border border-status-running/20 bg-status-running-bg text-status-running">
                        <MailCheck className="h-5 w-5" aria-hidden="true" />
                    </div>

                    <h1 className="text-xl font-semibold tracking-tight text-foreground">
                        Check your inbox
                    </h1>
                    <p className="mt-1 mb-6 text-sm text-muted-foreground">
                        If <span className="font-medium text-foreground">{email}</span> is
                        registered, a reset link is on its way. Check your spam folder too.
                    </p>

                    <Link
                        href="/login"
                        className="inline-flex h-9 w-full items-center justify-center rounded-sm bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors duration-150 hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                    >
                        Return to sign in
                    </Link>
                </div>
            ) : (
                /* ── Form state ── */
                <>
                    <div className="mb-6">
                        <h1 className="text-xl font-semibold tracking-tight text-foreground">
                            Reset password
                        </h1>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Enter your email and we&apos;ll send a reset link.
                        </p>
                    </div>

                    {error && (
                        <div className="mb-5">
                            <AuthAlert variant="error" message={error} />
                        </div>
                    )}

                    <form onSubmit={handleSubmit} noValidate className="space-y-4">
                        <TextField
                            ref={emailRef}
                            label="Email"
                            type="email"
                            id="fp-email"
                            autoComplete="username"
                            required
                            placeholder="you@example.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                        />

                        <div className="pt-1">
                            <AuthButton loading={status === "loading"}>
                                Send reset link
                            </AuthButton>
                        </div>
                    </form>
                </>
            )}
        </div>
    );
}
