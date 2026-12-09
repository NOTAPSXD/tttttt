"use client";

import { useState } from "react";
import axios from "axios";
import { useRouter } from "next/navigation";
import { Plus, Loader2, Cloud, CheckCircle, AlertCircle } from "lucide-react";
import { toast } from "sonner";

export default function VisiHostImporter() {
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
            const res = await axios.post("/api/admin/visihost", { svs: trimmed });
            if (res.data.success) {
                toast.success(`VisiHost VPS "${res.data.server.name}" (SVS: ${trimmed}) imported successfully!`);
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
        <div className="bg-[var(--bg-canvas)] border border-zinc-800 rounded-[6px] p-5 hover:border-zinc-700 transition-colors">
            <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-[4px] bg-blue-950/40 border border-blue-900/50 flex items-center justify-center text-blue-400">
                        <Plus className="w-4 h-4" />
                    </div>
                    <div>
                        <h4 className="text-sm font-bold text-white">Import VisiHost Cloud VPS</h4>
                        <p className="text-xs text-zinc-400">Fetch instance by SVS ID from Virtualizor and register it in database</p>
                    </div>
                </div>
                <span className="text-[11px] font-mono text-zinc-500 bg-zinc-900 px-2.5 py-1 rounded border border-zinc-800">
                    SVS Auto-Fetch
                </span>
            </div>

            <form onSubmit={handleImport} className="flex flex-col sm:flex-row gap-3 mt-4">
                <div className="relative flex-1">
                    <input
                        type="text"
                        value={svs}
                        onChange={(e) => setSvs(e.target.value)}
                        placeholder="Enter Server SVS ID (e.g. 2534)"
                        disabled={loading}
                        className="w-full bg-zinc-900/80 border border-zinc-800 text-white placeholder-zinc-500 text-sm rounded-[4px] px-3.5 py-2.5 focus:outline-none focus:border-blue-500 font-mono transition-colors"
                    />
                </div>
                <button
                    type="submit"
                    disabled={loading || !svs.trim()}
                    className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-semibold px-5 py-2.5 rounded-[4px] flex items-center justify-center gap-2 transition-all shrink-0 cursor-pointer  active:scale-98"
                >
                    {loading ? (
                        <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Fetching from VisiHost...
                        </>
                    ) : (
                        <>
                            <Plus className="w-4 h-4" />
                            Import to Platform
                        </>
                    )}
                </button>
            </form>
        </div>
    );
}
