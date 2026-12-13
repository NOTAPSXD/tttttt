"use client";

import { useState } from "react";
import axios from "axios";
import { Calendar, X, Loader2, AlertCircle } from "lucide-react";
import { Button } from "@/app/components/ui/button";

interface RenewalDateModalProps {
    serverId: string;
    serverName: string;
    currentRenewalDate?: string | null;
    onClose: () => void;
    onUpdate: (newDate: string | null) => void;
}

export default function RenewalDateModal({
    serverId,
    serverName,
    currentRenewalDate,
    onClose,
    onUpdate
}: RenewalDateModalProps) {
    const [renewalDate, setRenewalDate] = useState(
        currentRenewalDate ? new Date(currentRenewalDate).toISOString().split('T')[0] : ''
    );
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleSave = async () => {
        setLoading(true);
        setError('');
        try {
            await axios.patch(`/api/admin/server/${serverId}/renewal`, {
                renewalDate: renewalDate || null
            });
            onUpdate(renewalDate || null);
            onClose();
        } catch (e: any) {
            setError(e.response?.data?.error || 'Failed to update renewal date');
        } finally {
            setLoading(false);
        }
    };

    const getDaysUntilRenewal = () => {
        if (!renewalDate) return null;
        const today = new Date();
        const renewal = new Date(renewalDate);
        const diffTime = renewal.getTime() - today.getTime();
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        return diffDays;
    };

    const daysUntil = getDaysUntilRenewal();

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-[2px] z-50 flex items-center justify-center p-4">
            <div className="bg-surface-elevated w-full max-w-md rounded-lg border border-border-strong shadow-lg overflow-hidden">
                {/* Modal Header */}
                <div className="px-5 py-4 border-b border-border flex justify-between items-center">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-sm bg-surface-sunken border border-border flex items-center justify-center text-primary">
                            <Calendar className="w-4 h-4" />
                        </div>
                        <div>
                            <h3 className="text-sm font-semibold text-foreground">Set Renewal Date</h3>
                            <p className="text-xs text-muted-foreground mt-0.5">{serverName}</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1 rounded-sm text-muted-foreground hover:text-foreground hover:bg-surface-hover transition-colors"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Modal Body */}
                <div className="p-5 space-y-4">
                    <div className="space-y-1.5">
                        <label className="text-xs font-medium text-muted-foreground">Renewal Date</label>
                        <input
                            type="date"
                            value={renewalDate}
                            onChange={(e) => setRenewalDate(e.target.value)}
                            className="w-full h-9 bg-surface-sunken border border-border rounded-sm px-3 text-foreground text-xs focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
                        />
                        {renewalDate && (
                            <button
                                type="button"
                                onClick={() => setRenewalDate('')}
                                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                            >
                                Clear date
                            </button>
                        )}
                    </div>

                    {/* Days Until Renewal */}
                    {daysUntil !== null && (
                        <div className={`p-3 rounded-sm border flex items-start gap-2.5 ${daysUntil < 0
                                ? 'bg-status-stopped-bg border-status-stopped/25 text-status-stopped'
                                : daysUntil <= 7
                                    ? 'bg-status-pending-bg border-status-pending/25 text-status-pending'
                                    : 'bg-status-running-bg border-status-running/25 text-status-running'
                            }`}>
                            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                            <div>
                                <p className="text-xs font-semibold tabular-nums">
                                    {daysUntil < 0
                                        ? `Expired ${Math.abs(daysUntil)} days ago`
                                        : daysUntil === 0
                                            ? 'Expires today'
                                            : daysUntil === 1
                                                ? 'Expires tomorrow'
                                                : `${daysUntil} days until renewal`
                                    }
                                </p>
                                <p className="text-[11px] text-muted-foreground mt-0.5">
                                    {new Date(renewalDate).toLocaleDateString('en-US', {
                                        weekday: 'long',
                                        year: 'numeric',
                                        month: 'long',
                                        day: 'numeric'
                                    })}
                                </p>
                            </div>
                        </div>
                    )}

                    {/* Error Message */}
                    {error && (
                        <div className="p-3 rounded-sm bg-status-stopped-bg border border-status-stopped/25 flex items-start gap-2.5 text-status-stopped">
                            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                            <p className="text-xs">{error}</p>
                        </div>
                    )}
                </div>

                {/* Modal Footer */}
                <div className="px-5 py-3.5 border-t border-border bg-surface-sunken flex justify-end gap-2">
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={onClose}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={handleSave}
                        disabled={loading}
                    >
                        {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        Save Changes
                    </Button>
                </div>
            </div>
        </div>
    );
}
