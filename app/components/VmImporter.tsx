"use client";

import { useState } from "react";
import axios from "axios";
import { useRouter } from "next/navigation";
import { Plus, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/app/components/ui/badge";
import { Button } from "@/app/components/ui/button";

export default function VmImporter({third = false}: {third?: boolean}) {
    const [svs, setSvs] = useState("");
    const [loading, setLoading] = useState(false);
    const router = useRouter();

    const handleImport = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = svs.trim();
        if (!trimmed) {
            toast.error("Please enter a valid SVS ID (e.g. 2534)");
            return;
        }

        setLoading(true);
        try {
            const res = await axios.post(third ? "/api/admin/vm2-import?vm=3" : "/api/admin/vm2-import", { svs: trimmed });
            if (res.data.success) {
                toast.success(`VPS "${res.data.server.name}" (ID: ${trimmed}) imported successfully!`);
                setSvs("");
                router.refresh();
            } else {
                toast.error(res.data.error || "Failed to import VPS");
            }
        } catch (err: any) {
            const msg = err.response?.data?.error || err.message || "Import failed";
            toast.error(`Import Error: ${msg}`);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="bg-surface border border-border rounded-md p-4 hover:border-border-strong transition-colors">
            <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-sm bg-primary-soft border border-primary/20 flex items-center justify-center text-primary">
                        <Plus className="w-4 h-4" />
                    </div>
                    <div>
                        <h4 className="text-sm font-semibold text-foreground">Import {third ? "VM3" : "VM2"} VPS</h4>
                        <p className="text-xs text-muted-foreground">Fetch an instance by ID from the selected cluster and register it</p>
                    </div>
                </div>
                <Badge variant="default" className="font-mono">SVS Auto-Fetch</Badge>
            </div>

            <form onSubmit={handleImport} className="flex flex-col sm:flex-row gap-2.5 mt-3">
                <div className="relative flex-1">
                    <input
                        type="text"
                        value={svs}
                        onChange={(e) => setSvs(e.target.value)}
                        placeholder="Enter Server SVS ID (e.g. 2534)"
                        disabled={loading}
                        className="w-full h-9 bg-surface-sunken border border-border text-foreground placeholder:text-subtle-foreground text-xs rounded-sm px-3 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 font-mono transition-colors"
                    />
                </div>
                <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    disabled={loading || !svs.trim()}
                    className="shrink-0"
                >
                    {loading ? (
                        <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Importing...
                        </>
                    ) : (
                        <>
                            <Plus className="w-3.5 h-3.5" />
                            Import to Platform
                        </>
                    )}
                </Button>
            </form>
        </div>
    );
}
