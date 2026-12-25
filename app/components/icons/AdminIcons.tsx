/**
 * AdminIcons — a bespoke, geometric SVG icon set for the CrateHost admin
 * console. Every glyph is hand-drawn on a 24x24 grid with a 1.75 stroke,
 * round caps/joins and a shared 2px corner radius, so the whole set reads
 * as one family instead of a pile of imported icon libraries.
 *
 * Rules for this file:
 *  - pure SVG only (no icon-font, no emoji, no third-party dependency)
 *  - `currentColor` for every stroke so icons inherit the text colour
 *  - keep the 24x24 box: artwork should sit inside a 3..21 safe area
 */

import type { ReactNode, SVGProps } from "react";

export interface AdminIconProps extends Omit<SVGProps<SVGSVGElement>, "children"> {
    /** Pixel size for both axes. Defaults to 24 (the grid is 24x24). */
    size?: number | string;
    /** Accessible label. Omit for decorative icons. */
    label?: string;
}

function Icon({
    size = 24,
    label,
    strokeWidth = 1.75,
    children,
    ...rest
}: AdminIconProps & { children: ReactNode }) {
    return (
        <svg
            viewBox="0 0 24 24"
            width={size}
            height={size}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden={label ? undefined : true}
            role={label ? "img" : undefined}
            {...rest}
        >
            {label ? <title>{label}</title> : null}
            {children}
        </svg>
    );
}

/* ── Navigation ─────────────────────────────────────────────────────── */

/** Four machined cells — the console landing grid. */
export function GridIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
            <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
            <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
            <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
        </Icon>
    );
}

/** Shield with a health pulse — admin overview. */
export function AdminShieldIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <path d="M12 2.75 19.25 5.4v6.05c0 4.35-2.95 8.25-7.25 9.8-4.3-1.55-7.25-5.45-7.25-9.8V5.4L12 2.75Z" />
            <path d="M8.4 12.1h1.9l1.25-2.7 1.7 5.4 1.05-2.7h1.3" />
        </Icon>
    );
}

/** Stacked rack units — servers and cluster A. */
export function ServerStackIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <rect x="3" y="4" width="18" height="7" rx="2" />
            <rect x="3" y="13" width="18" height="7" rx="2" />
            <circle cx="6.5" cy="7.5" r="1" fill="currentColor" stroke="none" />
            <path d="M10 7.5h5" />
            <circle cx="6.5" cy="16.5" r="1" fill="currentColor" stroke="none" />
            <path d="M10 16.5h5" />
        </Icon>
    );
}

/** Single rack unit — one server. */
export function ServerIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <rect x="3" y="4.5" width="18" height="6" rx="2" />
            <rect x="3" y="13.5" width="18" height="6" rx="2" />
            <circle cx="6.5" cy="7.5" r="1" fill="currentColor" stroke="none" />
            <path d="M10 7.5h5" />
            <circle cx="6.5" cy="16.5" r="1" fill="currentColor" stroke="none" />
            <path d="M10 16.5h5" />
        </Icon>
    );
}

/** Browser frame — web-session provider (cluster B). */
export function BrowserIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <rect x="2.5" y="4" width="19" height="16" rx="2.5" />
            <path d="M2.5 8.5h19" />
            <circle cx="5.75" cy="6.25" r="0.8" fill="currentColor" stroke="none" />
        </Icon>
    );
}

/** Three nodes wired together — cluster C. */
export function NodeMeshIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <circle cx="12" cy="5" r="2.5" />
            <circle cx="5" cy="18" r="2.5" />
            <circle cx="19" cy="18" r="2.5" />
            <path d="M10.75 7.05 6.4 15.75" />
            <path d="M13.25 7.05 17.6 15.75" />
            <path d="M7.5 18h9" />
        </Icon>
    );
}

/** Archive box — removed servers. */
export function ArchiveIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <rect x="3" y="4" width="18" height="4.5" rx="1.5" />
            <path d="M5 8.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19V8.5" />
            <path d="M9.75 12.5h4.5" />
        </Icon>
    );
}

/** Stacked planes — offerings catalogue. */
export function LayersIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <path d="M12 3.5 20.5 7.8 12 12.1 3.5 7.8 12 3.5Z" />
            <path d="m4.6 12.3 7.4 3.9 7.4-3.9" />
            <path d="m4.6 16.6 7.4 3.9 7.4-3.9" />
        </Icon>
    );
}

/** Two figures — users & quotas. */
export function UsersIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <circle cx="9.5" cy="8" r="3.25" />
            <path d="M3.75 19.5a5.75 5.75 0 0 1 11.5 0" />
            <path d="M16.2 5.3a3.25 3.25 0 0 1 0 5.4" />
            <path d="M17.2 14.6a5.75 5.75 0 0 1 3.05 4.9" />
        </Icon>
    );
}

/** Key head and teeth — API keys. */
export function KeyIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <circle cx="8" cy="12" r="4" />
            <path d="M12 12h8.5" />
            <path d="M17.5 12v3" />
            <path d="M20.5 12v2.5" />
        </Icon>
    );
}

/** Fingerprint — SSH keys & cloud-init. */
export function FingerprintIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <path d="M12 3.75a8.25 8.25 0 0 0-8.25 8.25v1.5" />
            <path d="M12 3.75a8.25 8.25 0 0 1 8.25 8.25v3" />
            <path d="M8.25 12a3.75 3.75 0 0 1 7.5 0v4.5" />
            <path d="M12 12v8.25" />
            <path d="M6.5 17.5V20" />
        </Icon>
    );
}

/** Pulse trace — events & audit log. */
export function ActivityIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <path d="M3 12h3.5l2.5-6.5 4 13 2.5-6.5H21" />
        </Icon>
    );
}

/** Bar readout — analytics. */
export function ChartBarsIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <rect x="3.5" y="12.5" width="4" height="8" rx="1.5" />
            <rect x="10" y="6" width="4" height="14.5" rx="1.5" />
            <rect x="16.5" y="9.5" width="4" height="11" rx="1.5" />
        </Icon>
    );
}

/** Horn — announcements. */
export function MegaphoneIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <path d="M4.5 9.5h3L16 5v14l-8.5-4.5h-3A1.5 1.5 0 0 1 3 13v-2a1.5 1.5 0 0 1 1.5-1.5Z" />
            <path d="M19 9.5a4 4 0 0 1 0 5" />
            <path d="M6 14.5V18" />
        </Icon>
    );
}

/** Envelope — send mail. */
export function MailIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
            <path d="m3.5 7.5 7.4 5.3a2 2 0 0 0 2.2 0l7.4-5.3" />
        </Icon>
    );
}

/** Document with rules — mail logs. */
export function FileTextIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <path d="M14 3.5H7.5A1.5 1.5 0 0 0 6 5v14a1.5 1.5 0 0 0 1.5 1.5h9A1.5 1.5 0 0 0 18 19V7.5L14 3.5Z" />
            <path d="M14 3.5v4h4" />
            <path d="M9 12h6M9 15.5h6" />
        </Icon>
    );
}

/** Terminal prompt — DB console. */
export function TerminalIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <rect x="2.5" y="4.5" width="19" height="15" rx="2.5" />
            <path d="m7 10 2.5 2.5L7 15" />
            <path d="M12.5 15h4.5" />
        </Icon>
    );
}

/** Database cylinder — data surfaces. */
export function DatabaseIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <ellipse cx="12" cy="6" rx="7.5" ry="3" />
            <path d="M4.5 6v12c0 1.66 3.36 3 7.5 3s7.5-1.34 7.5-3V6" />
            <path d="M19.5 12c0 1.66-3.36 3-7.5 3s-7.5-1.34-7.5-3" />
        </Icon>
    );
}

/** Bell — notifications. */
export function BellIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <path d="M6.75 10.25a5.25 5.25 0 0 1 10.5 0c0 1.6.3 2.9.8 3.9.35.7-.15 1.6-.95 1.6H6.9c-.8 0-1.3-.9-.95-1.6.5-1 .8-2.3.8-3.9Z" />
            <path d="M9.75 18.25a2.25 2.25 0 0 0 4.5 0" />
        </Icon>
    );
}

/** Sliders — settings. */
export function SlidersIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <path d="M4 7.5h8.5M17 7.5h3" />
            <circle cx="14.75" cy="7.5" r="2.25" />
            <path d="M4 16.5h3M11.5 16.5H20" />
            <circle cx="9.25" cy="16.5" r="2.25" />
        </Icon>
    );
}

/* ── Actions ────────────────────────────────────────────────────────── */

/** Isometric cube — offerings / provisioning. */
export function CubeIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <path d="M12 2.75 20.5 7.5v9L12 21.25 3.5 16.5v-9L12 2.75Z" />
            <path d="M3.5 7.5 12 12.25 20.5 7.5" />
            <path d="M12 12.25v9" />
        </Icon>
    );
}

/** Person with a plus — new account. */
export function UserPlusIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <circle cx="10" cy="8" r="3.5" />
            <path d="M4 19.75a6 6 0 0 1 12 0" />
            <path d="M18.5 7.5v6M15.5 10.5h6" />
        </Icon>
    );
}

/** Gauge — utilisation readout. */
export function GaugeIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <path d="M4 18a8 8 0 1 1 16 0" />
            <path d="m12 18 4.6-4.6" />
            <circle cx="12" cy="18" r="1.5" fill="currentColor" stroke="none" />
        </Icon>
    );
}

/** Chain link — assignment. */
export function LinkIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <path d="M10.2 13.8a4 4 0 0 0 5.6 0l2.6-2.6a4 4 0 0 0-5.6-5.6l-1 1" />
            <path d="M13.8 10.2a4 4 0 0 0-5.6 0l-2.6 2.6a4 4 0 0 0 5.6 5.6l1-1" />
        </Icon>
    );
}

/** Empty rack slot — a server without an owner. */
export function SlotIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <rect x="3.5" y="3.5" width="17" height="17" rx="3" strokeDasharray="3 2.5" />
            <path d="M9 12h6" />
        </Icon>
    );
}

/** Lightning — power / quick action. */
export function BoltIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <path d="M13.5 2.75 6.5 13.25h4.75L10.5 21.25 17.5 10.75h-4.75L13.5 2.75Z" />
        </Icon>
    );
}

/** Circular arrows — refresh. */
export function RefreshIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
            <path d="M20.5 6.5V11H16" />
        </Icon>
    );
}

/** Magnifier — search. */
export function SearchIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <circle cx="10.75" cy="10.75" r="6.5" />
            <path d="m15.6 15.6 4.15 4.15" />
        </Icon>
    );
}

/** Tick — selected state. */
export function CheckIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <path d="m5 12.5 4.5 4.5L19 7" />
        </Icon>
    );
}

/** Diagonal arrow — drill in. */
export function ArrowUpRightIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <path d="M7.5 16.5 16.5 7.5" />
            <path d="M9 7.5h7.5V15" />
        </Icon>
    );
}

/* ── Chrome ─────────────────────────────────────────────────────────── */

export function MenuIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <path d="M4 7h16M4 12h16M4 17h16" />
        </Icon>
    );
}

export function CloseIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <path d="m6.5 6.5 11 11M17.5 6.5l-11 11" />
        </Icon>
    );
}

/** Panel with the divider on the left — collapse the rail. */
export function PanelLeftIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <rect x="3" y="4" width="18" height="16" rx="2.5" />
            <path d="M9.5 4v16" />
            <path d="m13.5 9.5-2.5 2.5 2.5 2.5" />
        </Icon>
    );
}

/** Panel with the divider on the left and the arrow pointing out — expand. */
export function PanelLeftOpenIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <rect x="3" y="4" width="18" height="16" rx="2.5" />
            <path d="M9.5 4v16" />
            <path d="m11.5 9.5 2.5 2.5-2.5 2.5" />
        </Icon>
    );
}

/** Arrow out of a bracket — sign out. */
export function LogoutIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <path d="M14.5 4.5h3.25A1.75 1.75 0 0 1 19.5 6.25v11.5a1.75 1.75 0 0 1-1.75 1.75H14.5" />
            <path d="m9.75 8.25-3.5 3.75 3.5 3.75" />
            <path d="M6.25 12H16" />
        </Icon>
    );
}

/** Chevron pointing right — breadcrumbs. */
export function ChevronRightIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <path d="m9.5 6 6 6-6 6" />
        </Icon>
    );
}

/** Chevron pointing down — menus. */
export function ChevronDownIcon(props: AdminIconProps) {
    return (
        <Icon {...props}>
            <path d="m6 9.5 6 6 6-6" />
        </Icon>
    );
}

/** Shared type for every icon in this file. */
export type AdminIconType = (props: AdminIconProps) => ReactNode;
