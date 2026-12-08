"use client";

import { ConvexError } from "convex/values";
import { useState, type ReactNode } from "react";

export const Loading = () => (
  <p role="status" className="mt-5 text-muted">
    Loading…
  </p>
);

export const Empty = ({ children }: { children: ReactNode }) => (
  <p className="card mt-5 text-muted">{children}</p>
);

const TONES = {
  neutral: "border-line text-muted",
  good: "border-pine text-pine",
  wait: "border-ink bg-signal text-ink",
  bad: "border-stamp text-stamp",
};

export const Badge = ({
  tone = "neutral",
  children,
}: {
  tone?: keyof typeof TONES;
  children: ReactNode;
}) => (
  <span
    className={`inline-block rounded border px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${TONES[tone]}`}
  >
    {children}
  </span>
);

/** Runs a mutation, tracks progress and turns failures into a readable message. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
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
  return { run, busy, message };
}
