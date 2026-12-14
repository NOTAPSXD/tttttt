/**
 * Login page — progressive 2FA (VirtFusion 1:1 layout)
 *
 * Step 1: email + password
 *   POST /api/auth/2fa-challenge { action:"issue" }
 *   → { requires2fa: false }  → signIn() directly
 *   → { requires2fa: true, challengeToken }  → go to step 2
 *
 * Step 2: 6-digit TOTP / recovery code
 *   POST /api/auth/2fa-challenge { action:"verify" }
 *   → { ok: true }  → green checkmark verified state → signIn() with email + password + otp
 */
"use client";

import { useEffect, useRef, useState, Suspense } from "react";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import axios from "axios";
import { ArrowLeft } from "lucide-react";
import {
    TextField,
    PasswordField,
    OtpField,
    AuthButton,
    AuthAlert,
    LanguageSelector,
} from "@/app/components/auth";

type Step = "credentials" | "otp" | "verified";

interface ChallengeIssueResponse {
    requires2fa: boolean;
    challengeToken?: string;
}

function LoginForm() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const justRegistered = searchParams.get("registered") === "true";

    // Step 1 state
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");

    // Step 2 state
    const [step, setStep] = useState<Step>("credentials");
    const [challengeToken, setChallengeToken] = useState("");
    const [otp, setOtp] = useState("");

    // UI state
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    // Focus management
    const emailRef = useRef<HTMLInputElement>(null);
    const otpRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        emailRef.current?.focus();
    }, []);

    useEffect(() => {
        if (step === "otp") {
            setTimeout(() => otpRef.current?.focus(), 60);
        }
    }, [step]);

    const handleCredentials = async (e: React.FormEvent) => {
        e.preventDefault();
        if (loading) return;
        setLoading(true);
        setError("");

        try {
            const { data } = await axios.post<ChallengeIssueResponse>(
                "/api/auth/2fa-challenge",
                { action: "issue", email, password }
            );

            if (data.requires2fa) {
                setChallengeToken(data.challengeToken!);
                setStep("otp");
            } else {
                await doSignIn("");
            }
        } catch (err: any) {
            const msg = err?.response?.data?.error;
            if (err?.response?.status === 429) {
                setError(msg ?? "Too many attempts. Please wait before trying again.");
            } else {
                setError("Invalid email or password.");
            }
        } finally {
            setLoading(false);
        }
    };

    const handleOtp = async (e: React.FormEvent) => {
        e.preventDefault();
        if (loading) return;
        setLoading(true);
        setError("");

        try {
            await axios.post("/api/auth/2fa-challenge", {
                action: "verify",
                challengeToken,
                code: otp,
            });

            setStep("verified");
            await doSignIn(otp);
        } catch (err: any) {
            const msg = err?.response?.data?.error;
            if (err?.response?.status === 429) {
                setError(msg ?? "Too many attempts. Please wait before trying again.");
            } else if (err?.response?.status === 400) {
                setError("Verification expired. Please sign in again.");
                handleBack();
            } else {
                setError(msg ?? "Invalid verification code.");
            }
        } finally {
            setLoading(false);
        }
    };

    const doSignIn = async (code: string) => {
        const res = await signIn("credentials", {
            email,
            password,
            otp: code,
            redirect: false,
        });

        if (res?.error) {
            setError("Invalid email or password.");
            setStep("credentials");
        } else {
            router.push("/client");
            router.refresh();
        }
    };

    const handleBack = () => {
        setStep("credentials");
        setOtp("");
        setError("");
        setChallengeToken("");
        setTimeout(() => emailRef.current?.focus(), 60);
    };

    return (
        <div>
            {justRegistered && step === "credentials" && (
                <div className="mb-5">
                    <AuthAlert variant="success" message="Account created — you can sign in now." />
                </div>
            )}

            {/* ── Step 1: credentials (matches VirtFusion 091846 / 091849) ── */}
            {step === "credentials" && (
                <>
                    <div className="mb-7">
                        <h1 className="text-[28px] font-bold tracking-tight text-foreground leading-tight">
                            Welcome back
                        </h1>
                        <p className="mt-1.5 text-[15px] text-muted-foreground">
                            Login to your dashboard.
                        </p>
                    </div>

                    {error && (
                        <div className="mb-5">
                            <AuthAlert variant="error" message={error} />
                        </div>
                    )}

                    <form onSubmit={handleCredentials} noValidate className="space-y-5">
                        <TextField
                            ref={emailRef}
                            label="Email address"
                            type="email"
                            id="login-email"
                            autoComplete="username"
                            required
                            placeholder="you@example.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                        />

                        <div>
                            <PasswordField
                                label="Password"
                                id="login-password"
                                autoComplete="current-password"
                                required
                                placeholder="••••••••••"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                            />
                            <div className="mt-2.5 flex justify-end">
                                <Link
                                    href="/forgot-password"
                                    className="text-[13px] text-muted-foreground transition-colors duration-150 hover:text-foreground"
                                >
                                    Lost password?
                                </Link>
                            </div>
                        </div>

                        <div className="pt-0.5">
                            <AuthButton loading={loading}>Login</AuthButton>
                        </div>
                    </form>

                    <div className="mt-5">
                        <LanguageSelector />
                    </div>

                    <p className="mt-6 text-center text-[13px] text-muted-foreground">
                        Don&apos;t have an account?{" "}
                        <Link
                            href="/register"
                            className="font-medium text-foreground transition-colors duration-150 hover:text-[#3b82f6]"
                        >
                            Create account
                        </Link>
                    </p>
                </>
            )}

            {/* ── Step 2: 2FA OTP ── */}
            {step === "otp" && (
                <>
                    <button
                        type="button"
                        onClick={handleBack}
                        className="mb-6 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        Back to login
                    </button>

                    <div className="mb-7">
                        <h1 className="text-[26px] font-bold tracking-tight text-foreground leading-tight">
                            Two-factor authentication
                        </h1>
                        <p className="mt-1.5 text-[15px] text-muted-foreground">
                            Enter the 6-digit code from your authenticator app, or a recovery code.
                        </p>
                    </div>

                    {error && (
                        <div className="mb-5">
                            <AuthAlert variant="error" message={error} />
                        </div>
                    )}

                    <form onSubmit={handleOtp} noValidate className="space-y-5">
                        <OtpField
                            ref={otpRef}
                            label="Verification code"
                            id="login-otp"
                            value={otp}
                            onChange={(e) => setOtp(e.target.value)}
                            placeholder="123456"
                        />

                        <AuthButton loading={loading}>Verify</AuthButton>
                    </form>

                    <p className="mt-5 text-center text-[13px] text-muted-foreground">
                        Lost access to your app?{" "}
                        <span className="text-foreground">
                            Use a recovery code above.
                        </span>
                    </p>
                </>
            )}

            {/* ── Step 3: 2FA Verified Checkmark (matches VirtFusion 091923) ── */}
            {step === "verified" && (
                <div className="flex flex-col items-center justify-center py-12" aria-live="polite">
                    <svg
                        viewBox="0 0 80 80"
                        className="h-20 w-20 text-[#16a34a]"
                        fill="none"
                        aria-label="Two-factor authentication verified"
                    >
                        <circle
                            cx="40"
                            cy="40"
                            r="36"
                            stroke="currentColor"
                            strokeWidth="3.5"
                        />
                        <path
                            d="M25 41.5L35.5 51.5L56 30"
                            stroke="currentColor"
                            strokeWidth="4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        />
                    </svg>
                </div>
            )}
        </div>
    );
}

export default function LoginPage() {
    return (
        <Suspense fallback={null}>
            <LoginForm />
        </Suspense>
    );
}
