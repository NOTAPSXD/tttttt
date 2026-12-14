/**
 * LanguageSelector — VirtFusion-style language dropdown below auth CTA.
 */
"use client";

import { useState, useRef, useEffect } from "react";
import { ChevronDown, Check } from "lucide-react";
import { cn } from "@/app/components/ui/cn";

interface LanguageOption {
    code: string;
    label: string;
    flag: "gb" | "de" | "fr" | "es" | "in";
}

const LANGUAGES: LanguageOption[] = [
    { code: "en", label: "English", flag: "gb" },
    { code: "de", label: "Deutsch", flag: "de" },
    { code: "fr", label: "Français", flag: "fr" },
    { code: "es", label: "Español", flag: "es" },
    { code: "hi", label: "हिन्दी", flag: "in" },
];

function FlagIcon({ flag }: { flag: LanguageOption["flag"] }) {
    if (flag === "gb") {
        return (
            <svg viewBox="0 0 60 36" className="h-3.5 w-5 shrink-0 rounded-[2px]" aria-hidden="true">
                <clipPath id="gb-clip">
                    <rect width="60" height="36" rx="2" />
                </clipPath>
                <g clipPath="url(#gb-clip)">
                    <rect width="60" height="36" fill="#012169" />
                    <path d="M0,0 L60,36 M60,0 L0,36" stroke="#fff" strokeWidth="6" />
                    <path d="M0,0 L60,36 M60,0 L0,36" stroke="#C8102E" strokeWidth="3.2" />
                    <path d="M30,0 V36 M0,18 H60" stroke="#fff" strokeWidth="10" />
                    <path d="M30,0 V36 M0,18 H60" stroke="#C8102E" strokeWidth="6" />
                </g>
            </svg>
        );
    }
    if (flag === "de") {
        return (
            <svg viewBox="0 0 60 36" className="h-3.5 w-5 shrink-0 rounded-[2px]" aria-hidden="true">
                <rect width="60" height="12" y="0" fill="#000" />
                <rect width="60" height="12" y="12" fill="#DD0000" />
                <rect width="60" height="12" y="24" fill="#FFCE00" />
            </svg>
        );
    }
    if (flag === "fr") {
        return (
            <svg viewBox="0 0 60 36" className="h-3.5 w-5 shrink-0 rounded-[2px]" aria-hidden="true">
                <rect width="20" height="36" x="0" fill="#002395" />
                <rect width="20" height="36" x="20" fill="#fff" />
                <rect width="20" height="36" x="40" fill="#ED2939" />
            </svg>
        );
    }
    if (flag === "es") {
        return (
            <svg viewBox="0 0 60 36" className="h-3.5 w-5 shrink-0 rounded-[2px]" aria-hidden="true">
                <rect width="60" height="9" y="0" fill="#AA151B" />
                <rect width="60" height="18" y="9" fill="#F1BF00" />
                <rect width="60" height="9" y="27" fill="#AA151B" />
            </svg>
        );
    }
    return (
        <svg viewBox="0 0 60 36" className="h-3.5 w-5 shrink-0 rounded-[2px]" aria-hidden="true">
            <rect width="60" height="12" y="0" fill="#FF9933" />
            <rect width="60" height="12" y="12" fill="#FFFFFF" />
            <rect width="60" height="12" y="24" fill="#138808" />
            <circle cx="30" cy="18" r="4" fill="none" stroke="#000080" strokeWidth="1.2" />
        </svg>
    );
}

export function LanguageSelector({ className }: { className?: string }) {
    const [open, setOpen] = useState(false);
    const [selected, setSelected] = useState<LanguageOption>(LANGUAGES[0]);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        try {
            const saved = window.localStorage.getItem("cratehost_lang");
            const found = LANGUAGES.find((l) => l.code === saved);
            if (found) setSelected(found);
        } catch {
            // ignore storage errors
        }
    }, []);

    useEffect(() => {
        if (!open) return;
        const onDown = (e: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setOpen(false);
            }
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") setOpen(false);
        };
        document.addEventListener("mousedown", onDown);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("mousedown", onDown);
            document.removeEventListener("keydown", onKey);
        };
    }, [open]);

    const handleSelect = (lang: LanguageOption) => {
        setSelected(lang);
        setOpen(false);
        try {
            window.localStorage.setItem("cratehost_lang", lang.code);
        } catch {
            // ignore
        }
    };

    return (
        <div ref={containerRef} className={cn("relative", className)}>
            <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                aria-expanded={open}
                aria-haspopup="listbox"
                aria-label="Select language"
                className="flex h-11 w-full items-center justify-between rounded-md border border-[var(--auth-border)] bg-surface-sunken px-3.5 text-[15px] text-foreground transition-colors hover:border-[var(--auth-border-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b82f6]"
            >
                <span className="flex items-center gap-2.5">
                    <FlagIcon flag={selected.flag} />
                    <span>{selected.label}</span>
                </span>
                <ChevronDown
                    className={cn(
                        "h-4 w-4 text-muted-foreground transition-transform duration-150",
                        open && "rotate-180"
                    )}
                    aria-hidden="true"
                />
            </button>

            {open && (
                <ul
                    role="listbox"
                    aria-label="Languages"
                    className="absolute left-0 right-0 top-full z-20 mt-1.5 overflow-hidden rounded-md border border-border-strong bg-surface-elevated py-1 shadow-lg"
                >
                    {LANGUAGES.map((lang) => {
                        const isSelected = lang.code === selected.code;
                        return (
                            <li key={lang.code} role="option" aria-selected={isSelected}>
                                <button
                                    type="button"
                                    onClick={() => handleSelect(lang)}
                                    className={cn(
                                        "flex w-full items-center justify-between px-3.5 py-2 text-left text-[14px] transition-colors hover:bg-surface-hover",
                                        isSelected ? "font-medium text-foreground" : "text-muted-foreground"
                                    )}
                                >
                                    <span className="flex items-center gap-2.5">
                                        <FlagIcon flag={lang.flag} />
                                        <span>{lang.label}</span>
                                    </span>
                                    {isSelected && <Check className="h-4 w-4 text-[#3b82f6]" aria-hidden="true" />}
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}

export default LanguageSelector;
