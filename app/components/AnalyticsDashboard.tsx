"use client";

import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { Users, Server, Activity, TrendingUp } from "lucide-react";

interface AnalyticsData {
    userGrowth: Array<{ month: string; users: number }>;
    serverUsage: Array<{ name: string; value: number }>;
    activityTrend: Array<{ date: string; actions: number }>;
    summary?: {
        totalUsers: number;
        adminCount: number;
        clientCount: number;
        totalServers: number;
        runningServers: number;
        uptime: string;
    };
}

export default function AnalyticsDashboard({ data }: { data: AnalyticsData }) {
    const COLORS = [
        "var(--accent-primary)",
        "var(--status-running)",
        "var(--status-pending)",
        "var(--status-suspended)",
    ];

    const tooltipStyle = {
        backgroundColor: "var(--bg-elevated)",
        border: "1px solid var(--border-strong)",
        borderRadius: "6px",
        color: "var(--text-primary)",
        fontSize: "12px",
    };

    return (
        <div className="space-y-4 md:space-y-6">
            {/* Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
                <MetricCard
                    icon={<Users className="w-4 h-4 text-primary" />}
                    label="Total Users"
                    value={data.summary?.totalUsers.toString() || "0"}
                    change={data.summary ? `${data.summary.adminCount} Admin, ${data.summary.clientCount} Client` : "N/A"}
                    positive={true}
                />
                <MetricCard
                    icon={<Server className="w-4 h-4 text-primary" />}
                    label="Total Servers"
                    value={data.summary?.totalServers.toString() || "0"}
                    change={`${data.summary?.runningServers || 0} Running`}
                    positive={true}
                />
                <MetricCard
                    icon={<Activity className="w-4 h-4 text-status-running" />}
                    label="Uptime"
                    value={data.summary?.uptime || "0%"}
                    change="System Health"
                    positive={true}
                />
                <MetricCard
                    icon={<TrendingUp className="w-4 h-4 text-status-pending" />}
                    label="Growth"
                    value={data.userGrowth.length > 1 ? `+${data.userGrowth[data.userGrowth.length - 1].users - data.userGrowth[data.userGrowth.length - 2].users}` : "0"}
                    change="This Month"
                    positive={true}
                />
            </div>

            {/* Charts Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
                {/* User Growth Chart */}
                <div className="bg-surface border border-border p-4 md:p-5 rounded-md">
                    <h3 className="text-sm font-semibold text-foreground mb-4">User Growth</h3>
                    <div className="h-48 md:h-64">
                        <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={data.userGrowth}>
                                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-default)" vertical={false} />
                                <XAxis
                                    dataKey="month"
                                    stroke="var(--text-muted)"
                                    tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
                                    axisLine={{ stroke: "var(--border-default)" }}
                                    tickLine={false}
                                />
                                <YAxis
                                    stroke="var(--text-muted)"
                                    tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
                                    axisLine={false}
                                    tickLine={false}
                                />
                                <Tooltip
                                    contentStyle={tooltipStyle}
                                    itemStyle={{ color: "var(--text-primary)" }}
                                    labelStyle={{ color: "var(--text-secondary)" }}
                                />
                                <Line
                                    type="monotone"
                                    dataKey="users"
                                    stroke="var(--accent-primary)"
                                    strokeWidth={2}
                                    dot={{ fill: "var(--accent-primary)", r: 3 }}
                                    activeDot={{ r: 5 }}
                                />
                            </LineChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Server Distribution */}
                <div className="bg-surface border border-border p-4 md:p-5 rounded-md">
                    <h3 className="text-sm font-semibold text-foreground mb-4">Server Distribution</h3>
                    <div className="h-48 md:h-64 flex items-center justify-center">
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie
                                    data={data.serverUsage}
                                    cx="50%"
                                    cy="50%"
                                    labelLine={false}
                                    label={({ name, percent }) => `${name} ${((percent ?? 0) * 100).toFixed(0)}%`}
                                    outerRadius={typeof window !== "undefined" && window.innerWidth < 768 ? 60 : 80}
                                    fill="var(--accent-primary)"
                                    dataKey="value"
                                    stroke="var(--bg-surface)"
                                    strokeWidth={2}
                                >
                                    {data.serverUsage.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                    ))}
                                </Pie>
                                <Tooltip
                                    contentStyle={tooltipStyle}
                                    itemStyle={{ color: "var(--text-primary)" }}
                                />
                            </PieChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Activity Trend */}
                <div className="bg-surface border border-border p-4 md:p-5 rounded-md lg:col-span-2">
                    <h3 className="text-sm font-semibold text-foreground mb-4">Activity Trend (Last 7 Days)</h3>
                    <div className="h-48 md:h-64">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={data.activityTrend}>
                                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-default)" vertical={false} />
                                <XAxis
                                    dataKey="date"
                                    stroke="var(--text-muted)"
                                    tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
                                    axisLine={{ stroke: "var(--border-default)" }}
                                    tickLine={false}
                                />
                                <YAxis
                                    stroke="var(--text-muted)"
                                    tick={{ fill: "var(--text-secondary)", fontSize: 11 }}
                                    axisLine={false}
                                    tickLine={false}
                                />
                                <Tooltip
                                    contentStyle={tooltipStyle}
                                    itemStyle={{ color: "var(--text-primary)" }}
                                    labelStyle={{ color: "var(--text-secondary)" }}
                                    cursor={{ fill: "var(--bg-hover)" }}
                                />
                                <Bar dataKey="actions" fill="var(--accent-primary)" radius={[4, 4, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>
        </div>
    );
}

function MetricCard({ icon, label, value, change, positive }: any) {
    // Check if change is a percentage/number or descriptive text
    const isNumeric = change.includes('%') || change.includes('+') || change.includes('-');

    return (
        <div className="bg-surface border border-border p-4 rounded-md hover:border-border-strong transition-colors">
            <div className="flex items-center justify-between mb-3">
                <div className="w-8 h-8 rounded-sm bg-surface-sunken border border-border flex items-center justify-center">
                    {icon}
                </div>
                <span className={`text-xs font-medium tabular-nums ${isNumeric
                        ? (positive ? "text-status-running" : "text-status-stopped")
                        : "text-muted-foreground"
                    }`}>
                    {change}
                </span>
            </div>
            <p className="text-xs text-muted-foreground font-medium mb-1">{label}</p>
            <p className="text-2xl font-semibold text-foreground tabular-nums">{value}</p>
        </div>
    );
}
