// Only fields used by customer controls. Never forward a provider envelope.
export function publicStats(raw: any) {
    if (!raw) return null;
    const scalar = (v: unknown) =>
        typeof v === "string" || typeof v === "number" || typeof v === "boolean" ? v : null;
    const pick = (obj: any, fields: string) =>
        Object.fromEntries(fields.split(" ").map((key) => [key, scalar(obj?.[key])]));
    const primary = raw.network?.primary;
    const addresses = (list: any) =>
        Array.isArray(list)
            ? list.map((ip) =>
                  typeof ip === "string" ? { address: ip } : pick(ip, "address gateway netmask"),
              )
            : [];
    const counters = raw.state?.network?.primary?.traffic;
    return {
        ...pick(raw, "name hostname cpu memory disk uefi cpuModel"),
        os: typeof raw.os === "string" ? { name: raw.os } : pick(raw.os, "name kernel"),
        storage: Array.isArray(raw.storage)
            ? raw.storage.map((disk: any) => pick(disk, "id primary capacity used"))
            : [],
        network: {
            primary: {
                ipv4: addresses(primary?.ipv4),
                ipv6: addresses(primary?.ipv6),
                limit: scalar(primary?.limit),
            },
        },
        state: raw.state
            ? {
                  ...pick(
                      raw.state,
                      "status running cpu memory cpuPct memUsedMb memPct cpuAvailable memAvailable trafficAvailable cpu_count",
                  ),
                  network: { primary: { traffic: counters ? pick(counters, "rx tx total") : null } },
              }
            : null,
    };
}
