/**
 * AuthLayout
 *
 * VirtFusion-matched borderless centered auth canvas on `bg-canvas`
 * with top-right theme toggle and clean footer.
 */

import { BrandWordmark } from "@/app/components/BrandLogo";
import { ThemeToggle } from "@/app/components/ThemeProvider";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
    return (
        <div className="relative flex min-h-dvh flex-col items-center justify-center bg-canvas px-5 py-10 text-foreground sm:px-6">
            {/* Top-right theme toggle */}
            <div className="absolute right-4 top-4 z-10 sm:right-6 sm:top-6">
                <ThemeToggle />
            </div>

            {/* Centered auth container */}
            <div className="relative z-10 w-full max-w-[400px]">
                <div className="mb-7"><BrandWordmark /></div>
                {children}

                <footer className="mt-7 text-center text-[13px] text-subtle-foreground">
                    Powered by{" "}
                    <span className="font-medium text-muted-foreground">CrateHost</span>
                </footer>
            </div>
        </div>
    );
}
