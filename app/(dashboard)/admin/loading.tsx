export default function Loading() {
    return <div role="status" className="space-y-5 py-4 text-sm text-muted-foreground">
        Loading administration…
        <div className="h-24 rounded-xl bg-surface-sunken motion-safe:animate-pulse" />
        <div className="h-80 rounded-xl bg-surface-sunken motion-safe:animate-pulse" />
    </div>;
}
