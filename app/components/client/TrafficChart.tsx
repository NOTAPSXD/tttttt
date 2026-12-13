/**
 * TrafficChart — renders ONLY when meaningful network traffic data exists.
 */
"use client";

import { useMemo, useState } from "react";
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid,
    Tooltip, ResponsiveContainer,
} from "recharts";
import { ArrowDownToLine, ArrowUpFromLine, Activity } from "lucide-react";
import { Panel, PanelHeader, PanelTitle } from "@/app/components/ui/primitives";
import { ResourceBar } from "@/app/components/ui/progress";
import { TrafficSummary, formatGib } from "@/lib/clientserver";
import { cn } from "@/app/components/ui/cn";

export interface TrafficSample {
    t: number;      // unix ms
    rxGb: number;
    txGb: number;
    totalGb: number;
}

interface TrafficChartProps {
    traffic: TrafficSummary;
    samples?: TrafficSample[];
}

type Period = "week" | "month";

interface Bucket {
    label: string;   // unique x-axis label
    inGb:  number;
    outGb: number;
}

/* Collapse samples into N time-buckets, using deltas between adjacent points */
function bucketize(samples: TrafficSample[], count: number): Bucket[] {
    if (samples.length < 2) return [];

    const usable = samples.slice(-count * 4);
    const size   = Math.max(1, Math.floor(usable.length / count));
    const result: Bucket[] = [];

    for (let i = 0; i < usable.length - 1; i += size) {
        const slice = usable.slice(i, i + size + 1);
        const first = slice[0];
        const last  = slice[slice.length - 1];

        const d    = new Date(last.t);
        const span = last.t - usable[0].t;
        const label =
            span > 86_400_000
                ? d.toLocaleDateString("en-US", { month: "short", day: "numeric" })
                : d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });

        result.push({
            label,
            inGb:  Math.max(0, +(last.rxGb - first.rxGb).toFixed(4)),
            outGb: Math.max(0, +(last.txGb - first.txGb).toFixed(4)),
        });
    }

    const seen = new Set<string>();
    return result
        .slice(-count)
        .map(b => {
            if (seen.has(b.label)) {
                return null;
            }
            seen.add(b.label);
            return b;
        })
        .filter((b): b is Bucket => b !== null);
}

interface CustomTooltipProps {
    active?: boolean;
    payload?: Array<{
        name?: string;
        value?: number | string;
        color?: string;
    }>;
    label?: string;
}

function ChartTooltip({ active, payload, label }: CustomTooltipProps) {
    if (!active || !payload?.length) return null;
    return (
        <div className="rounded-sm border border-border-strong bg-surface-elevated px-3 py-2 text-xs tabular-nums shadow-md">
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                {label}
            </p>
            {payload.map((p) => (
                <div key={p.name} className="flex items-center gap-2 py-0.5 text-[11px]">
                    <span
                        className="inline-block h-2 w-2 shrink-0 rounded-full"
                        style={{ background: p.color }}
                        aria-hidden="true"
                    />
                    <span className="text-muted-foreground">
                        {p.name === "inGb" ? "Inbound" : "Outbound"}
                    </span>
                    <span className="ml-auto font-mono font-semibold text-foreground">
                        {formatGib(Number(p.value ?? 0), 2)}
                    </span>
                </div>
            ))}
        </div>
    );
}

export function TrafficChart({ traffic, samples = [] }: TrafficChartProps) {
    const [period, setPeriod] = useState<Period>("week");

    const buckets = useMemo(
        () => bucketize(samples, period === "week" ? 7 : 30),
        [samples, period],
    );

    const hasData = traffic && (traffic.totalGb > 0 || buckets.length > 0);
    if (!hasData) return null;

    const freeGb =
        traffic.allowanceGb != null
            ? Math.max(0, traffic.allowanceGb - traffic.totalGb)
            : null;

    const usagePct = traffic.allowanceGb && traffic.allowanceGb > 0
        ? Math.min(100, (traffic.totalGb / traffic.allowanceGb) * 100)
        : null;

    const barColor = usagePct != null
        ? usagePct > 90 ? "stopped"
        : usagePct >= 70 ? "pending"
        : "primary"
        : "primary";

    return (
        <Panel flush>
            <PanelHeader>
                <div className="flex items-center gap-2">
                    <Activity className="h-3.5 w-3.5 text-subtle-foreground" aria-hidden="true" />
                    <PanelTitle>Network Traffic</PanelTitle>
                </div>

                {/* Week / Month segmented control */}
                <div
                    className="flex items-center rounded-sm border border-border bg-surface-sunken p-0.5"
                    role="group"
                    aria-label="Traffic timeline range"
                >
                    {(["week", "month"] as Period[]).map((p) => (
                        <button
                            key={p}
                            type="button"
                            onClick={() => setPeriod(p)}
                            className={cn(
                                "rounded-sm px-2.5 py-1 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                                period === p
                                    ? "bg-surface text-foreground"
                                    : "text-muted-foreground hover:text-foreground",
                            )}
                            aria-pressed={period === p}
                        >
                            {p === "week" ? "Week" : "Month"}
                        </button>
                    ))}
                </div>
            </PanelHeader>

            <div className="space-y-5 p-5">
                {/* Metric Summary Wells */}
                <div className="grid grid-cols-3 gap-3">
                    {[
                        { icon: <ArrowDownToLine className="h-3.5 w-3.5" />, label: "Inbound",  value: traffic.rxGb,    iconClass: "text-primary" },
                        { icon: <ArrowUpFromLine className="h-3.5 w-3.5" />, label: "Outbound", value: traffic.txGb,    iconClass: "text-status-running" },
                        { icon: <Activity        className="h-3.5 w-3.5" />, label: "Total",    value: traffic.totalGb, iconClass: "text-muted-foreground" },
                    ].map(({ icon, label, value, iconClass }) => (
                        <div
                            key={label}
                            className="rounded-sm border border-border bg-surface-sunken p-3"
                        >
                            <p className="mb-1 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-subtle-foreground">
                                <span className={iconClass} aria-hidden="true">{icon}</span>
                                {label}
                            </p>
                            <p className="font-mono text-sm font-semibold tabular-nums text-foreground">
                                {formatGib(value)}
                            </p>
                        </div>
                    ))}
                </div>

                {/* Bar chart — only when bucketed time-series samples exist */}
                {buckets.length > 1 && (
                    <div className="h-40 w-full" aria-label="Network traffic bar chart">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                                data={buckets}
                                margin={{ top: 4, right: 0, left: -20, bottom: 0 }}
                                barGap={2}
                            >
                                <CartesianGrid
                                    strokeDasharray="3 3"
                                    stroke="var(--border-default)"
                                    vertical={false}
                                />
                                <XAxis
                                    dataKey="label"
                                    tick={{ fill: "var(--text-secondary)", fontSize: 10 }}
                                    tickLine={false}
                                    axisLine={{ stroke: "var(--border-default)" }}
                                />
                                <YAxis
                                    tick={{ fill: "var(--text-secondary)", fontSize: 10 }}
                                    tickLine={false}
                                    axisLine={false}
                                    tickFormatter={(v: number) =>
                                        v === 0 ? "0"
                                        : v >= 1  ? `${v.toFixed(1)}GB`
                                        : `${(v * 1024).toFixed(0)}MB`
                                    }
                                    width={48}
                                />
                                <Tooltip
                                    content={<ChartTooltip />}
                                    cursor={{ fill: "var(--bg-hover)" }}
                                />
                                <Bar dataKey="inGb"  name="inGb"  fill="var(--accent-primary)" radius={[3, 3, 0, 0]} maxBarSize={14} />
                                <Bar dataKey="outGb" name="outGb" fill="var(--status-running)" radius={[3, 3, 0, 0]} maxBarSize={14} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                )}

                {/* Allowance bar */}
                {traffic.allowanceGb != null && usagePct != null && (
                    <div>
                        <div className="mb-2 flex items-center justify-between text-xs">
                            <span className="text-muted-foreground">
                                {formatGib(traffic.totalGb)} of {formatGib(traffic.allowanceGb)} used
                            </span>
                            <span className="font-mono font-semibold tabular-nums text-foreground">
                                {usagePct.toFixed(1)}%
                            </span>
                        </div>
                        <ResourceBar
                            value={usagePct}
                            max={100}
                            color={barColor}
                            height="sm"
                        />
                        {freeGb != null && (
                            <p className="mt-1.5 text-[11px] text-muted-foreground">
                                {formatGib(freeGb)} remaining this billing cycle
                            </p>
                        )}
                    </div>
                )}
            </div>
        </Panel>
    );
}

export default TrafficChart;
