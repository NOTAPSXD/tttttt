"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import { Play, RotateCcw, Maximize2, Minimize2, Terminal, ShieldAlert, Trash2 } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { Badge, StatusBadge } from "@/app/components/ui/badge";
import { StatusDot } from "@/app/components/ui/primitives";
import { cn } from "@/app/components/ui/cn";

const DEFAULT_CODE = `// Backfill that only runs once via migration 001. Safe to re-run:
const missing = await User.find({ emailLower: { $exists: false } }, { email: 1 });
let fixed = 0;
for (const u of missing) {
    if (!u.email) continue;
    u.emailLower = String(u.email).trim().toLowerCase();
    await u.save({ validateBeforeSave: false });
    fixed++;
}
console.log("emailLower backfilled for", fixed, "users");
return { fixed };

// Cosmetics: normalize login email lookups
const dupes = await User.aggregate([
    { $group: { _id: "$emailLower", count: { $sum: 1 } } },
    { $match: { count: { $gt: 1 } } },
]);
return { fixed, dupeEmails: dupes.length };
`;

export default function AdminConsolePage() {
    const [code, setCode] = useState(DEFAULT_CODE);
    const [running, setRunning] = useState(false);
    const [out, setOut] = useState<any>(null);
    const [err, setErr] = useState("");
    const [isFullscreen, setIsFullscreen] = useState(false);

    const run = async () => {
        setRunning(true);
        setErr("");
        setOut(null);
        try {
            const res = await axios.post("/api/admin/console", { code });
            setOut(res.data);
        } catch (e: any) {
            setErr(e?.response?.data?.error || e?.message || String(e));
        } finally {
            setRunning(false);
        }
    };

    const handleReconnect = () => {
        setErr("");
        setOut(null);
    };

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape" && isFullscreen) {
                setIsFullscreen(false);
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [isFullscreen]);

    const statusTone = running ? "pending" : err || (out && !out.ok) ? "stopped" : "running";
    const statusLabel = running ? "Executing" : err || (out && !out.ok) ? "Error" : "Ready";

    return (
        <div className="min-h-screen bg-canvas text-foreground font-sans">
            <div
                className={cn(
                    "mx-auto px-4 lg:px-6 py-6 space-y-5",
                    isFullscreen ? "fixed inset-0 z-50 bg-canvas max-w-none overflow-y-auto" : "max-w-5xl",
                )}
            >
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-5">
                    <div>
                        <div className="flex items-center gap-2.5">
                            <h1 className="text-xl font-semibold tracking-tight text-foreground flex items-center gap-2">
                                <Terminal className="w-5 h-5 text-primary" />
                                Admin Console
                            </h1>
                            <Badge variant="primary" className="gap-1">
                                <ShieldAlert className="w-3 h-3" />
                                SUPER_ADMIN
                            </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                            Paste a maintenance script and execute it against the production database. Every run is audited.
                        </p>
                    </div>

                    <div className="flex items-center gap-2">
                        <Button
                            variant="primary"
                            size="md"
                            onClick={run}
                            disabled={running || !code.trim()}
                            loading={running}
                        >
                            <Play className="w-3.5 h-3.5" />
                            {running ? "Running..." : "Execute Script"}
                        </Button>
                    </div>
                </div>

                {/* Dedicated Terminal Frame inside bg-surface border-border rounded-md */}
                <div className="bg-surface border border-border rounded-md overflow-hidden">
                    {/* Compact Top Toolbar */}
                    <div className="flex items-center justify-between px-4 py-2.5 bg-surface-sunken border-b border-border">
                        <div className="flex items-center gap-2.5">
                            <StatusDot tone={statusTone} pulse={running} />
                            <span className="text-xs font-mono font-medium text-foreground">
                                db-console://production
                            </span>
                            <StatusBadge label={statusLabel} tone={statusTone} pulse={running} />
                        </div>

                        <div className="flex items-center gap-1.5">
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={handleReconnect}
                                title="Reset output & reconnect"
                            >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Reconnect</span>
                            </Button>
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setCode("")}
                                title="Clear editor"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Clear</span>
                            </Button>
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setIsFullscreen((prev) => !prev)}
                                title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
                            >
                                {isFullscreen ? (
                                    <Minimize2 className="w-3.5 h-3.5" />
                                ) : (
                                    <Maximize2 className="w-3.5 h-3.5" />
                                )}
                                <span className="hidden sm:inline">
                                    {isFullscreen ? "Exit" : "Fullscreen"}
                                </span>
                            </Button>
                        </div>
                    </div>

                    {/* Dedicated Dark Terminal Surface (#070a0f) */}
                    <div className="p-3 bg-[#070a0f]">
                        <textarea
                            value={code}
                            onChange={(e) => setCode(e.target.value)}
                            spellCheck={false}
                            className={cn(
                                "w-full bg-[#070a0f] text-[#e2e8f0] border border-white/10 rounded-sm p-3.5 font-mono text-xs leading-relaxed focus:outline-none focus:border-primary/60 focus:ring-2 focus:ring-primary/20 resize-y",
                                isFullscreen ? "h-[45vh]" : "h-72",
                            )}
                            placeholder="// const users = await User.find({}); ..."
                        />
                    </div>
                </div>

                {/* Error Banner */}
                {err && (
                    <div className="p-4 rounded-md bg-status-stopped-bg border border-status-stopped/30 text-status-stopped text-xs font-mono whitespace-pre-wrap">
                        {err}
                    </div>
                )}

                {/* Execution Output */}
                {out && (
                    <div className="bg-surface border border-border rounded-md overflow-hidden">
                        <div className="flex items-center justify-between px-4 py-2.5 bg-surface-sunken border-b border-border">
                            <div className="flex items-center gap-2.5">
                                <StatusBadge
                                    label={out.ok ? "OK" : "Failed"}
                                    tone={out.ok ? "running" : "stopped"}
                                />
                                <span className="text-xs font-mono tabular-nums text-muted-foreground">
                                    {out.durationMs}ms
                                </span>
                                {out.timeout && (
                                    <StatusBadge label="Timed out" tone="pending" />
                                )}
                            </div>
                            <span className="text-[11px] font-mono text-subtle-foreground">
                                Execution Output
                            </span>
                        </div>

                        <div className="p-4 bg-[#070a0f] space-y-3 font-mono text-xs">
                            {(out.printed || []).length > 0 && (
                                <div className="rounded-sm border border-white/10 bg-black/30 p-3 text-[#cbd5e1] whitespace-pre-wrap">
                                    {(out.printed || []).map((l: string, i: number) => (
                                        <pre key={i} className="m-0">
                                            {l}
                                        </pre>
                                    ))}
                                </div>
                            )}

                            {out.result !== null && out.result !== undefined && (
                                <div className="rounded-sm border border-emerald-500/20 bg-emerald-950/20 p-3 text-emerald-300 whitespace-pre-wrap">
                                    <pre className="m-0">
                                        {typeof out.result === "string"
                                            ? out.result
                                            : JSON.stringify(out.result, null, 2)}
                                    </pre>
                                </div>
                            )}

                            {out.error && (
                                <div className="rounded-sm border border-status-stopped/30 bg-status-stopped-bg p-3 text-status-stopped whitespace-pre-wrap">
                                    {out.error}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
