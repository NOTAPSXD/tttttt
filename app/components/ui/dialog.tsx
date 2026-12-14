"use client";

import * as React from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { AnimatePresence, motion } from "framer-motion";
import { X, AlertTriangle, ShieldAlert } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { cn } from "@/app/components/ui/cn";

// ── Radix Dialog Primitives (Dokploy / shadcn pattern) ───────────────────────

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogPortal = DialogPrimitive.Portal;
export const DialogClose = DialogPrimitive.Close;

export const DialogOverlay = React.forwardRef<
    React.ComponentRef<typeof DialogPrimitive.Overlay>,
    React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
    <DialogPrimitive.Overlay
        ref={ref}
        data-slot="dialog-overlay"
        className={cn(
            "fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px]",
            "data-[state=open]:animate-in data-[state=closed]:animate-out",
            "data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
            className,
        )}
        {...props}
    />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

export const DialogContent = React.forwardRef<
    React.ComponentRef<typeof DialogPrimitive.Content>,
    React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
        showCloseButton?: boolean;
    }
>(({ className, children, showCloseButton = true, ...props }, ref) => (
    <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Content
            ref={ref}
            data-slot="dialog-content"
            className={cn(
                "fixed left-1/2 top-1/2 z-50 grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 rounded-lg border border-border-strong bg-surface-elevated p-6 shadow-xl duration-200 sm:max-w-lg",
                "data-[state=open]:animate-in data-[state=closed]:animate-out",
                "data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
                "data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95",
                className,
            )}
            {...props}
        >
            {children}
            {showCloseButton && (
                <DialogPrimitive.Close
                    className="absolute right-4 top-4 rounded-sm p-1 text-muted-foreground opacity-70 transition-opacity hover:bg-surface-hover hover:text-foreground hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:pointer-events-none"
                    aria-label="Close"
                >
                    <X className="h-4 w-4" aria-hidden="true" />
                </DialogPrimitive.Close>
            )}
        </DialogPrimitive.Content>
    </DialogPortal>
));
DialogContent.displayName = DialogPrimitive.Content.displayName;

export function DialogHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
    return (
        <div
            data-slot="dialog-header"
            className={cn("flex flex-col gap-1.5 text-center sm:text-left", className)}
            {...props}
        />
    );
}

export function DialogFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
    return (
        <div
            data-slot="dialog-footer"
            className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)}
            {...props}
        />
    );
}

export const DialogTitle = React.forwardRef<
    React.ComponentRef<typeof DialogPrimitive.Title>,
    React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
    <DialogPrimitive.Title
        ref={ref}
        data-slot="dialog-title"
        className={cn("text-base font-semibold leading-none tracking-tight text-foreground", className)}
        {...props}
    />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

export const DialogDescription = React.forwardRef<
    React.ComponentRef<typeof DialogPrimitive.Description>,
    React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
    <DialogPrimitive.Description
        ref={ref}
        data-slot="dialog-description"
        className={cn("text-[13px] leading-relaxed text-muted-foreground", className)}
        {...props}
    />
));
DialogDescription.displayName = DialogPrimitive.Description.displayName;

// ── Existing ConfirmDialog & DestructiveActionDialog ─────────────────────────

export interface ConfirmDialogProps {
    open: boolean;
    title: string;
    description?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    danger?: boolean;
    loading?: boolean;
    onConfirm: () => void;
    onCancel: () => void;
    children?: React.ReactNode;
}

export function ConfirmDialog({
    open,
    title,
    description,
    confirmLabel = "Confirm",
    cancelLabel = "Cancel",
    danger = false,
    loading = false,
    onConfirm,
    onCancel,
    children,
}: ConfirmDialogProps) {
    const dialogRef = React.useRef<HTMLDivElement>(null);
    const cancelButtonRef = React.useRef<HTMLButtonElement>(null);

    React.useEffect(() => {
        if (!open) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape" && !loading) {
                onCancel();
            }
        };

        document.addEventListener("keydown", handleKeyDown);
        const timer = setTimeout(() => {
            cancelButtonRef.current?.focus();
        }, 50);

        return () => {
            document.removeEventListener("keydown", handleKeyDown);
            clearTimeout(timer);
        };
    }, [open, loading, onCancel]);

    return (
        <AnimatePresence>
            {open && (
                <div
                    className="fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto p-4 sm:p-6"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="confirm-dialog-title"
                    aria-describedby={description ? "confirm-dialog-desc" : undefined}
                >
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => !loading && onCancel()}
                        className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
                        aria-hidden="true"
                    />
                    <motion.div
                        ref={dialogRef}
                        initial={{ opacity: 0, scale: 0.97, y: 8 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.97, y: 8 }}
                        transition={{ duration: 0.15, ease: "easeOut" }}
                        className={cn(
                            "relative w-full max-w-md overflow-hidden rounded-lg border border-border-strong bg-surface-elevated shadow-lg focus:outline-none",
                            danger && "border-status-stopped/35",
                        )}
                    >
                        <div className="p-5">
                            <button
                                type="button"
                                onClick={() => !loading && onCancel()}
                                disabled={loading}
                                className="absolute top-4 right-4 rounded-sm p-1 text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-40"
                                aria-label="Close dialog"
                            >
                                <X className="h-4 w-4" aria-hidden="true" />
                            </button>

                            <div className="flex items-start gap-3.5 pr-6">
                                {danger && (
                                    <div
                                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm border border-status-stopped/25 bg-status-stopped-bg text-status-stopped"
                                        aria-hidden="true"
                                    >
                                        <AlertTriangle className="h-4 w-4" />
                                    </div>
                                )}
                                <div className="min-w-0 flex-1">
                                    <h3
                                        id="confirm-dialog-title"
                                        className="text-sm font-semibold tracking-tight text-foreground"
                                    >
                                        {title}
                                    </h3>
                                    {description && (
                                        <p
                                            id="confirm-dialog-desc"
                                            className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground"
                                        >
                                            {description}
                                        </p>
                                    )}
                                </div>
                            </div>

                            {children && <div className="mt-4">{children}</div>}
                        </div>

                        <div className="flex items-center justify-end gap-2 border-t border-border bg-surface-sunken px-5 py-3.5">
                            <Button
                                ref={cancelButtonRef}
                                type="button"
                                size="sm"
                                variant="secondary"
                                disabled={loading}
                                onClick={onCancel}
                            >
                                {cancelLabel}
                            </Button>
                            <Button
                                size="sm"
                                variant={danger ? "danger" : "primary"}
                                loading={loading}
                                onClick={onConfirm}
                                className={cn(
                                    danger && "bg-status-stopped text-white border-status-stopped hover:bg-status-stopped/90",
                                )}
                            >
                                {confirmLabel}
                            </Button>
                        </div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
}

export interface DestructiveActionDialogProps {
    open: boolean;
    title: string;
    description: string;
    matchPhrase?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    loading?: boolean;
    onConfirm: () => void;
    onCancel: () => void;
}

/**
 * Destructive confirmation modal (UX-layer safeguard)
 * Requires exact text match confirmation when `matchPhrase` is passed (e.g. server hostname or "DELETE")
 */
export function DestructiveActionDialog({
    open,
    title,
    description,
    matchPhrase,
    confirmLabel = "Confirm Action",
    cancelLabel = "Cancel",
    loading = false,
    onConfirm,
    onCancel,
}: DestructiveActionDialogProps) {
    const [inputVal, setInputVal] = React.useState("");
    const cancelButtonRef = React.useRef<HTMLButtonElement>(null);

    React.useEffect(() => {
        if (!open) {
            setInputVal("");
        }
    }, [open]);

    const isMatch = matchPhrase ? inputVal.trim() === matchPhrase.trim() : true;

    return (
        <AnimatePresence>
            {open && (
                <div
                    className="fixed inset-0 z-[95] flex items-center justify-center overflow-y-auto p-4 sm:p-6"
                    role="alertdialog"
                    aria-modal="true"
                    aria-labelledby="destructive-dialog-title"
                    aria-describedby="destructive-dialog-desc"
                >
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => !loading && onCancel()}
                        className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
                        aria-hidden="true"
                    />
                    <motion.div
                        initial={{ opacity: 0, scale: 0.97, y: 8 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.97, y: 8 }}
                        transition={{ duration: 0.15, ease: "easeOut" }}
                        className="relative w-full max-w-md overflow-hidden rounded-lg border border-status-stopped/35 bg-surface-elevated shadow-lg"
                    >
                        <div className="p-5">
                            <div className="flex items-start gap-3.5">
                                <div
                                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm border border-status-stopped/25 bg-status-stopped-bg text-status-stopped"
                                    aria-hidden="true"
                                >
                                    <ShieldAlert className="h-4 w-4" />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <h3
                                        id="destructive-dialog-title"
                                        className="text-sm font-semibold tracking-tight text-foreground"
                                    >
                                        {title}
                                    </h3>
                                    <p
                                        id="destructive-dialog-desc"
                                        className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground"
                                    >
                                        {description}
                                    </p>
                                </div>
                            </div>

                            {matchPhrase && (
                                <div className="mt-4 space-y-1.5">
                                    <label
                                        htmlFor="confirm-phrase-input"
                                        className="block text-xs font-medium text-muted-foreground"
                                    >
                                        Type{" "}
                                        <span className="select-all font-mono font-semibold text-status-stopped">
                                            {matchPhrase}
                                        </span>{" "}
                                        to confirm:
                                    </label>
                                    <input
                                        id="confirm-phrase-input"
                                        type="text"
                                        value={inputVal}
                                        onChange={(e) => setInputVal(e.target.value)}
                                        placeholder={matchPhrase}
                                        disabled={loading}
                                        className="h-9 w-full rounded-sm border border-border bg-surface-sunken px-3 text-[13px] text-foreground outline-none transition-colors focus:border-status-stopped focus:ring-2 focus:ring-status-stopped/20"
                                        autoComplete="off"
                                        spellCheck="false"
                                    />
                                </div>
                            )}
                        </div>

                        <div className="flex items-center justify-end gap-2 border-t border-border bg-surface-sunken px-5 py-3.5">
                            <Button
                                ref={cancelButtonRef}
                                type="button"
                                size="sm"
                                variant="secondary"
                                disabled={loading}
                                onClick={onCancel}
                            >
                                {cancelLabel}
                            </Button>
                            <Button
                                size="sm"
                                variant="danger"
                                disabled={!isMatch || loading}
                                loading={loading}
                                onClick={onConfirm}
                                className="bg-status-stopped text-white border-status-stopped hover:bg-status-stopped/90"
                            >
                                {confirmLabel}
                            </Button>
                        </div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
}

export default ConfirmDialog;
