/**
 * TrafficChart — VirtFusion-style Traffic Consumption card with subtle vertical bar chart background.
 */
"use client";

import { useMemo } from "react";
import { TrafficSummary, formatGib } from "@/lib/clientserver";

export interface TrafficSample {
    t: number; // unix ms
    rxGb: number;
    txGb: number;
    totalGb: number;
}

interface TrafficChartProps {
    traffic: TrafficSummary;
    samples?: TrafficSample[];
}

function formatTrafficPill(gib: number): string {
    if (!gib || gib <= 0) return "0 GB";
    return formatGib(gib, 1);
}

// Baseline ascending bar heights matching VirtFusion's subtle background chart
const BASELINE_BARS = [
    10, 12, 11, 14, 15, 13, 17, 19, 16, 21,
    24, 22, 27, 29, 25, 32, 36, 33, 41, 46,
    43, 52, 58, 55, 66, 74, 69, 80, 76, 62,
];

export function TrafficChart({ traffic, samples = [] }: TrafficChartProps) {
    const { wkRx, wkTx, wkTotal } = useMemo(() => {
        if (samples.length >= 2) {
            const first = samples[0];
            const last = samples[samples.length - 1];
            const rx = Math.max(0, last.rxGb - first.rxGb);
            const tx = Math.max(0, last.txGb - first.txGb);
            return { wkRx: rx, wkTx: tx, wkTotal: rx + tx };
        }
        return { wkRx: 0, wkTx: 0, wkTotal: 0 };
    }, [samples]);

    const bars = useMemo(() => {
        if (samples.length >= 6) {
            const slice = samples.slice(-30);
            const maxVal = Math.max(0.01, ...slice.map((s) => s.totalGb));
            return slice.map((s) => {
                const totalPct = Math.max(8, Math.round((s.totalGb / maxVal) * 85));
                const outShare = s.totalGb > 0 ? Math.min(0.45, Math.max(0.15, s.txGb / s.totalGb)) : 0.22;
                return { totalPct, outShare };
            });
        }
        return BASELINE_BARS.map((h) => ({ totalPct: h, outShare: 0.22 }));
    }, [samples]);

    return (
        <div className="relative overflow-hidden rounded-lg border border-border bg-surface p-5">
            {/* Subtle vertical bar chart background */}
            <div
                className="pointer-events-none absolute inset-x-0 bottom-0 flex h-32 items-end justify-between gap-1 px-2 opacity-55"
                aria-hidden="true"
            >
                {bars.map((bar, i) => {
                    const outHeight = Math.max(3, Math.round(bar.totalPct * bar.outShare));
                    const inHeight = Math.max(4, bar.totalPct - outHeight);
                    return (
                        <div
                            key={i}
                            className="flex flex-1 flex-col justify-end overflow-hidden rounded-t-[2px]"
                            style={{ height: `${bar.totalPct}%` }}
                        >
                            <div
                                className="w-full bg-amber-500/35 dark:bg-[#b45309]/40"
                                style={{ height: `${Math.round((outHeight / bar.totalPct) * 100)}%` }}
                            />
                            <div
                                className="w-full bg-blue-500/25 dark:bg-[#1558a6]/35"
                                style={{ height: `${Math.round((inHeight / bar.totalPct) * 100)}%` }}
                            />
                        </div>
                    );
                })}
            </div>

            {/* Foreground content */}
            <div className="relative z-10">
                <h2 className="text-[17px] font-medium tracking-tight text-foreground">
                    Traffic Consumption
                </h2>

                <div className="mt-5 grid grid-cols-[40px_1fr_1fr_1fr] items-center gap-x-2 gap-y-3.5 text-right">
                    <div />
                    <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                        IN
                    </div>
                    <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                        OUT
                    </div>
                    <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                        TOTAL
                    </div>

                    {/* Week Row */}
                    <div className="text-left text-xs text-muted-foreground">Wk</div>
                    <div>
                        <span className="inline-block rounded bg-blue-500/10 px-2.5 py-1 text-xs font-semibold tabular-nums text-blue-600 dark:bg-[#0f2544]/90 dark:text-[#3b82f6]">
                            {formatTrafficPill(wkRx)}
                        </span>
                    </div>
                    <div>
                        <span className="inline-block rounded bg-amber-500/10 px-2.5 py-1 text-xs font-semibold tabular-nums text-amber-600 dark:bg-[#2d1e0f]/90 dark:text-[#d97706]">
                            {formatTrafficPill(wkTx)}
                        </span>
                    </div>
                    <div className="text-xs font-semibold tabular-nums text-foreground">
                        {formatTrafficPill(wkTotal)}
                    </div>

                    {/* Month Row */}
                    <div className="text-left text-xs text-muted-foreground">Mo</div>
                    <div>
                        <span className="inline-block rounded bg-blue-500/10 px-2.5 py-1 text-xs font-semibold tabular-nums text-blue-600 dark:bg-[#0f2544]/90 dark:text-[#3b82f6]">
                            {formatTrafficPill(traffic?.rxGb ?? 0)}
                        </span>
                    </div>
                    <div>
                        <span className="inline-block rounded bg-amber-500/10 px-2.5 py-1 text-xs font-semibold tabular-nums text-amber-600 dark:bg-[#2d1e0f]/90 dark:text-[#d97706]">
                            {formatTrafficPill(traffic?.txGb ?? 0)}
                        </span>
                    </div>
                    <div className="text-xs font-semibold tabular-nums text-foreground">
                        {formatTrafficPill(traffic?.totalGb ?? 0)}
                    </div>
                </div>
            </div>
        </div>
    );
}

export default TrafficChart;
