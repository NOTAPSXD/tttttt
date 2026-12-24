"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Lightweight polling hook (no third-party data-fetching deps).
 *
 * Runs `fetcher` immediately, then schedules the next run `intervalMs`
 * after the previous one settles. Requests never overlap, so a slow
 * upstream cannot stack up duplicate samples or reorder updates.
 * `data` keeps the last successful value when a later poll fails;
 * `error`/`lastUpdated` let callers show that the data is stale.
 */
export function usePolling<T>(fetcher: () => Promise<T>, intervalMs: number, enabled = true) {
    const [data, setData] = useState<T | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [lastUpdated, setLastUpdated] = useState<number | null>(null);
    const fetcherRef = useRef(fetcher);
    fetcherRef.current = fetcher;
    const generationRef = useRef(0);
    const inFlightRef = useRef<Promise<void> | null>(null);

    const run = useCallback(async () => {
        if (inFlightRef.current) return inFlightRef.current;
        const generation = generationRef.current;
        const promise = (async () => {
            try {
                const result = await fetcherRef.current();
                if (generation !== generationRef.current) return;
                setData(result);
                setError(null);
                setLastUpdated(Date.now());
            } catch (err) {
                if (generation !== generationRef.current) return;
                setError(err instanceof Error ? err.message : "Polling failed");
            } finally {
                inFlightRef.current = null;
            }
        })();
        inFlightRef.current = promise;
        return promise;
    }, []);

    useEffect(() => {
        if (!enabled) return;

        let cancelled = false;
        let timer: ReturnType<typeof setTimeout> | undefined;

        const loop = async () => {
            await run();
            if (!cancelled) timer = setTimeout(loop, intervalMs);
        };
        // Let React finish mounting before starting network work. A discarded
        // Strict Mode effect must not occupy the first polling interval.
        queueMicrotask(() => { if (!cancelled) void loop(); });

        return () => {
            cancelled = true;
            generationRef.current += 1;
            if (timer) clearTimeout(timer);
        };
    }, [intervalMs, enabled, run]);

    return { data, error, lastUpdated, refresh: run };
}
