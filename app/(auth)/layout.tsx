/**
 * AuthLayout
 *
 * Centered single-card VirtFusion-inspired auth shell on `bg-canvas`
 * with subtle radial dot texture, top-right theme toggle, and brand mark.
 */

import { BrandWordmark } from "@/app/components/BrandLogo";
import { ThemeToggle } from "@/app/components/ThemeProvider";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
    return (
        <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-canvas px-4 py-10 text-foreground sm:px-6">
            {/* Subtle dot texture */}
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-30"
                style={{
                    backgroundImage:
                        "radial-gradient(var(--border-strong) 1px, transparent 1px)",
                    backgroundSize: "20px 20px",
                }}
            />

            {/* Top-right theme toggle */}
            <div className="absolute right-4 top-4 z-10 sm:right-6 sm:top-6">
                <ThemeToggle />
            </div>

            {/* Centered auth card */}
            <div className="relative z-10 w-full max-w-[420px] rounded-lg border border-border bg-surface p-6 sm:p-8">
                <div className="mb-6 flex justify-center">
                    <BrandWordmark />
                </div>

                {children}
            </div>

            <p className="relative z-10 mt-6 text-center font-mono text-[11px] text-subtle-foreground">
                &copy; {new Date().getFullYear()} CrateHost.in
            </p>
        </div>
    );
}
