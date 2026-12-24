// Long-running Next.js Node deployments. A MongoDB lease also covers
// multiple workers and external cron runs.
export async function register() {
    if (
        process.env.NEXT_RUNTIME !== "nodejs" ||
        process.env.NODE_ENV !== "production" ||
        !process.env.MONGODB_URI ||
        process.env.PANEL_AUTO_SYNC === "false" ||
        process.env.NEXT_PHASE === "phase-production-build"
    )
        return;
    const scope = globalThis as typeof globalThis & { panelSyncStarted?: boolean };
    if (scope.panelSyncStarted) return;
    scope.panelSyncStarted = true;
    const tick = async () => {
        try {
            const { runSync } = await import("./lib/sync");
            const result = await runSync({ scheduled: true });
            if (!result.ok && result.status !== 409)
                console.warn("Inventory sync unavailable", result.status);
        } catch {
            console.error("Inventory scheduler failed");
        }
    };
    setTimeout(() => {
        void tick();
        setInterval(tick, 10 * 60 * 1000).unref();
    }, 10000).unref();
}
