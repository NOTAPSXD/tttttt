"use client";

import { useEffect, useState } from "react";
import AnalyticsDashboard from "@/app/components/AnalyticsDashboard";
import { LoadingState } from "@/app/components/ui/primitives";

export default function AnalyticsPage() {
    const [data, setData] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchAnalytics();
    }, []);

    const fetchAnalytics = async () => {
        try {
            const response = await fetch("/api/admin/analytics");
            if (response.ok) {
                const analyticsData = await response.json();
                setData(analyticsData);
            }
        } catch (error) {
            console.error("Failed to fetch analytics:", error);
        } finally {
            setLoading(false);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[50vh]">
                <LoadingState message="Loading platform analytics..." className="w-full max-w-md" />
            </div>
        );
    }

    return (
        <div className="space-y-6 pb-16 max-w-[1600px] mx-auto">
            {/* Header */}
            <div>
                <h2 className="text-2xl font-semibold text-foreground tracking-tight">Analytics</h2>
                <p className="text-sm text-muted-foreground mt-1">
                    Comprehensive insights into platform performance and user activity
                </p>
            </div>

            {/* Analytics Dashboard */}
            {data && <AnalyticsDashboard data={data} />}
        </div>
    );
}
