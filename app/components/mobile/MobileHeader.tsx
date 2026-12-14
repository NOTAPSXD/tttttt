"use client";

import { Menu, X, ChevronLeft } from "lucide-react";
import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/app/components/ui/cn";

interface MobileHeaderProps {
    title: string;
    showBack?: boolean;
    backHref?: string;
    children?: React.ReactNode;
}

export default function MobileHeader({ title, showBack, backHref, children }: MobileHeaderProps) {
    const [menuOpen, setMenuOpen] = useState(false);
    const router = useRouter();
    const pathname = usePathname();

    const handleBack = () => {
        if (backHref) {
            router.push(backHref);
        } else {
            router.back();
        }
    };

    const navItems = [
        { label: "Dashboard", href: "/client" },
        { label: "Servers", href: "/client/servers" },
        { label: "Settings", href: "/client/settings" },
    ];

    return (
        <header className="md:hidden sticky top-0 z-40 bg-surface border-b border-border">
            <div className="flex items-center justify-between h-14 px-4">
                <div className="flex items-center gap-2">
                    {showBack && (
                        <button
                            type="button"
                            onClick={handleBack}
                            className="p-2 -ml-2 hover:bg-surface-hover rounded-md transition-colors"
                            aria-label="Go back"
                        >
                            <ChevronLeft className="w-5 h-5 text-muted-foreground" />
                        </button>
                    )}
                    <h1 className="text-[20px] font-normal tracking-tight text-foreground truncate max-w-[220px]">
                        {title}
                    </h1>
                </div>

                <div className="flex items-center gap-2">
                    {children}
                    <button
                        type="button"
                        onClick={() => setMenuOpen((prev) => !prev)}
                        className="flex h-9 w-10 items-center justify-center rounded-md border border-border-strong text-muted-foreground hover:bg-surface-hover hover:text-foreground transition-colors"
                        aria-label={menuOpen ? "Close menu" : "Open menu"}
                        aria-expanded={menuOpen}
                    >
                        {menuOpen ? (
                            <X className="w-5 h-5" />
                        ) : (
                            <Menu className="w-5 h-5" />
                        )}
                    </button>
                </div>
            </div>

            {menuOpen && (
                <div className="border-t border-border/60 bg-surface px-4 pb-4 pt-2">
                    <nav className="flex flex-col gap-1">
                        {navItems.map((item) => {
                            const active =
                                pathname === item.href ||
                                (item.href !== "/client" && pathname.startsWith(item.href));
                            return (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    onClick={() => setMenuOpen(false)}
                                    className={cn(
                                        "rounded-md px-3.5 py-2.5 text-[15px] transition-colors",
                                        active
                                            ? "bg-primary-soft font-medium text-[#60a5fa]"
                                            : "text-foreground/85 hover:bg-surface-hover hover:text-foreground"
                                    )}
                                >
                                    {item.label}
                                </Link>
                            );
                        })}
                    </nav>
                </div>
            )}
        </header>
    );
}
