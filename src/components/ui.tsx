"use client";

import { ConvexError } from "convex/values";
import { CheckCircle2, X } from "lucide-react";
import Link from "next/link";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Tone } from "@/lib/loans";

/* ---------- Status badges ---------- */

const TONES: Record<Tone, string> = {
  neutral: "border-line bg-card text-muted",
  good: "border-pine/30 bg-pine-soft text-pine",
  wait: "border-[#e0a800] bg-signal-soft text-ink",
  bad: "border-stamp/40 bg-stamp-soft text-stamp",
};

export const Badge = ({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) => (
  <span
    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${TONES[tone]}`}
  >
    {children}
  </span>
);

/* ---------- Loading and empty states ---------- */

export const Skeleton = ({ rows = 3 }: { rows?: number }) => (
  <div role="status" aria-label="Loading" className="mt-6 grid gap-4 sm:grid-cols-2">
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="card h-40 animate-pulse motion-reduce:animate-none">
        <div className="h-5 w-1/2 rounded bg-line" />
        <div className="mt-3 h-4 w-1/3 rounded bg-line/70" />
        <div className="mt-6 h-4 w-3/4 rounded bg-line/70" />
      </div>
    ))}
  </div>
);

/** Every empty state says what's going on and what to do next. */
export function Empty({
  icon,
  title,
  children,
  action,
}: {
  icon: ReactNode;
  title: string;
  children?: ReactNode;
  action?: { href: string; label: string };
}) {
  return (
    <div className="mt-6 flex flex-col items-center rounded-xl border border-dashed border-line bg-card/70 px-6 py-10 text-center">
      <span aria-hidden className="grid size-12 place-items-center rounded-full bg-board text-pine">
        {icon}
      </span>
      <p className="mt-3 font-display text-lg font-semibold">{title}</p>
      {children && <p className="mt-1 max-w-sm text-sm text-muted">{children}</p>}
      {action && (
        <Link href={action.href} className="btn btn-primary mt-5">
          {action.label}
        </Link>
      )}
    </div>
  );
}

export function SectionTitle({ children, count }: { children: ReactNode; count?: number }) {
  return (
    <h2 className="mt-10 flex items-center gap-2 font-display text-xl font-bold first:mt-6">
      {children}
      {count !== undefined && (
        <span className="rounded-full bg-board px-2 text-sm font-semibold text-muted">{count}</span>
      )}
    </h2>
  );
}

/* ---------- Toasts: confirm that something happened ---------- */

const ToastContext = createContext<(message: string) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; message: string }[]>([]);
  const show = useCallback((message: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, message }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 5000);
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto flex max-w-md items-center gap-3 rounded-lg bg-ink px-4 py-3 text-sm font-semibold text-white shadow-lg"
          >
            <CheckCircle2 aria-hidden className="size-5 shrink-0 text-signal" />
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/* ---------- Running mutations ---------- */

/**
 * Runs a mutation, tracks progress, and turns failures into a readable message
 * shown next to the button that caused it. Success shows a toast.
 */
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (action: () => Promise<unknown>, success?: string) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      if (success) toast(success);
      return true;
    } catch (e) {
      setError(
        e instanceof ConvexError && typeof e.data === "string"
          ? e.data
          : "Something went wrong. Please try again.",
      );
      return false;
    } finally {
      setBusy(false);
    }
  };
  const message = error && (
    <p role="alert" className="mt-3 text-sm font-semibold text-stamp">
      {error}
    </p>
  );
  return { run, busy, message, clearError: () => setError(null) };
}

/* ---------- Dialogs ---------- */

/** A native <dialog>: focus is trapped and Escape closes it, for free. */
export function Dialog({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="dialog-title"
      className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-xl border border-line bg-card p-0 text-ink shadow-2xl backdrop:bg-ink/45"
    >
      {open && (
        <div className="p-6">
          <div className="flex items-start justify-between gap-4">
            <h2 id="dialog-title" className="font-display text-xl font-bold">
              {title}
            </h2>
            <button onClick={onClose} className="-m-2 cursor-pointer rounded-md p-2 text-muted hover:text-ink" aria-label="Close">
              <X className="size-5" />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

/**
 * A button for anything that can't be undone. It spells out the consequence
 * before acting, instead of a generic "Are you sure?".
 */
export function ConfirmButton({
  label,
  title,
  body,
  confirmLabel,
  danger,
  success,
  onConfirm,
  className = "",
}: {
  label: ReactNode;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  success: string;
  onConfirm: () => Promise<unknown>;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const { run, busy, message, clearError } = useAction();
  const close = () => {
    setOpen(false);
    clearError();
  };
  return (
    <>
      <button className={`btn ${danger ? "btn-danger" : ""} ${className}`} onClick={() => setOpen(true)}>
        {label}
      </button>
      <Dialog open={open} onClose={close} title={title}>
        <div className="mt-2 text-muted">{body}</div>
        {message}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button className="btn" onClick={close}>
            Keep it
          </button>
          <button
            className={`btn ${danger ? "btn-danger-solid" : "btn-primary"}`}
            disabled={busy}
            onClick={async () => {
              if (await run(onConfirm, success)) setOpen(false);
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </Dialog>
    </>
  );
}
