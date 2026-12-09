/**
 * AuthLayout
 *
 * Flat, industrial split layout:
 *   Left  — brand statement on the canvas surface (1px rules, no imagery).
 *   Right — form column on the surface token.
 *
 * Desktop: two columns. Mobile: form only, full width.
 */

import { Check } from "lucide-react";
import { BrandWordmark } from "@/app/components/BrandLogo";

const BRAND_POINTS = [
    "Full control over your servers — start, stop, reboot, and monitor in real time.",
    "Instant alerts and usage insights keep you ahead of downtime.",
    "Secure by default with two-factor authentication and audit logs.",
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
    return (
        <div className="flex min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)] lg:min-h-screen">
            {/* Left: brand panel */}
            <div className="relative hidden flex-col overflow-hidden border-r border-[var(--border-default)] bg-[var(--bg-subtle)] lg:flex lg:w-[52%] xl:w-[55%]">
                <div className="flex h-full flex-col px-14 py-12 xl:px-16 xl:py-14">
                    <BrandWordmark markClassName="h-6 w-6" />

                    <div className="my-auto max-w-[380px]">
                        <p className="ch-overline mb-4 text-[var(--brand-primary)]">
                            VPS Management Platform
                        </p>

                        <h1 className="mb-4 text-[52px] font-bold leading-[1.08] tracking-[-0.03em] text-[var(--text-primary)]">
                            Manage your infrastructure with confidence.
                        </h1>

                        <p className="mb-8 text-[15px] leading-relaxed text-[var(--text-secondary)]">
                            One dashboard to provision, monitor, and control all your VPS instances — without the complexity.
                        </p>

                        <ul className="space-y-3 border-t border-[var(--border-default)] pt-6">
                            {BRAND_POINTS.map((point) => (
                                <li key={point} className="flex items-start gap-3">
                                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] border border-[var(--border-default)] text-[var(--brand-primary)]">
                                        <Check className="h-3 w-3" strokeWidth={1.5} />
                                    </span>
                                    <span className="text-[14px] leading-snug text-[var(--text-secondary)]">
                                        {point}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </div>

                    <p className="font-mono text-[11px] text-[var(--text-muted)]">
                        &copy; {new Date().getFullYear()} CrateHost.in
                    </p>
                </div>
            </div>

            {/* Right: form column */}
            <div className="flex min-h-dvh flex-1 flex-col items-center justify-center px-5 py-10 sm:px-8 lg:min-h-0">
                <div className="mb-8 flex w-full max-w-[400px] items-center gap-2.5 lg:hidden">
                    <BrandWordmark markClassName="h-5 w-5" />
                </div>

                <div className="w-full max-w-[400px]">
                    {children}
                </div>
            </div>
        </div>
    );
}
