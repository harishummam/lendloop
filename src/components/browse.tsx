"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import {
  AlertTriangle,
  CalendarDays,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import { api } from "@convex/_generated/api";
import {
  CATEGORIES,
  CONDITIONS,
  formatDay,
  formatRange,
  localDate,
  plural,
  type Category,
} from "@/lib/labels";
import { findClash, loanLength, nextFreeDay, suggestDates } from "@/lib/loans";
import { CategoryGlyph, CategoryIcon } from "./icons";
import { PageHeader } from "./shell";
import { Badge, Empty, Skeleton, useAction } from "./ui";

type Tool = FunctionReturnType<typeof api.tools.list>[number];

export function Browse() {
  // One query, filtered in the browser: switching filters is instant and
  // never flashes a loading state.
  const tools = useQuery(api.tools.list, {});
  const [category, setCategory] = useState<Category | null>(null);
  const [search, setSearch] = useState("");
  const [availableOnly, setAvailableOnly] = useState(false);

  const shown = useMemo(() => {
    const words = search.toLowerCase().trim();
    return (tools ?? []).filter(
      (t) =>
        (!category || t.category === category) &&
        (!availableOnly || !t.onLoan) &&
        (!words || `${t.name} ${t.description}`.toLowerCase().includes(words)),
    );
  }, [tools, category, search, availableOnly]);

  const filtered = Boolean(category || search || availableOnly);
  const reset = () => {
    setCategory(null);
    setSearch("");
    setAvailableOnly(false);
  };

  return (
    <>
      <PageHeader
        title="All tools"
        intro="Everything your neighbors are happy to lend. Pick your dates and the owner gets an email."
      />

      <div className="mt-6 grid gap-3">
        <label className="relative block max-w-md">
          <span className="sr-only">Search tools</span>
          <Search
            aria-hidden
            className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search, e.g. drill or tent"
            className="field mt-0 pl-9"
          />
        </label>
        <div
          role="group"
          aria-label="Filter by category"
          className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1"
        >
          <button
            className="chip"
            aria-pressed={category === null}
            onClick={() => setCategory(null)}
          >
            All
          </button>
          {(Object.keys(CATEGORIES) as Category[]).map((key) => (
            <button
              key={key}
              className="chip"
              aria-pressed={category === key}
              onClick={() => setCategory(key)}
            >
              <CategoryGlyph category={key} className="size-4" />
              {CATEGORIES[key]}
            </button>
          ))}
          <span aria-hidden className="mx-1 w-px shrink-0 bg-line" />
          <button
            className="chip"
            aria-pressed={availableOnly}
            onClick={() => setAvailableOnly(!availableOnly)}
          >
            Available now
          </button>
        </div>
      </div>

      {!tools ? (
        <Skeleton rows={4} />
      ) : shown.length === 0 ? (
        filtered ? (
          <div className="mt-6 text-center">
            <Empty icon={<Search className="size-5" />} title="No tools match">
              Try another word or category.
            </Empty>
            <button className="btn mt-4" onClick={reset}>
              <X aria-hidden className="size-4" />
              Clear filters
            </button>
          </div>
        ) : (
          <Empty
            icon={<Search className="size-5" />}
            title="The board is empty"
            action={{
              href: "/dashboard/listings?new=1",
              label: "List the first tool",
            }}
          >
            Be the first to share something.
          </Empty>
        )
      ) : (
        <>
          <p aria-live="polite" className="mt-5 text-sm text-muted">
            {plural(shown.length, "tool")}
            {filtered && " match"}
          </p>
          <ul className="mt-3 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {shown.map((tool) => (
              <ToolCard key={tool._id} tool={tool} />
            ))}
          </ul>
        </>
      )}
    </>
  );
}

/** Answers the borrower's real question, "when can I have it?", not just "is it out?". */
function Availability({ tool }: { tool: Tool }) {
  // A late tool has no honest "free from" date: say what we know instead.
  if (tool.booked.some((b) => b.endDate < localDate()))
    return <Badge tone="wait">Not returned yet</Badge>;
  const free = nextFreeDay(tool.booked);
  if (free === localDate()) return <Badge tone="good">Available now</Badge>;
  return <Badge>Free from {formatDay(free)}</Badge>;
}

function ToolCard({ tool }: { tool: Tool }) {
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  return (
    <li className="card flex flex-col">
      <div className="flex items-start gap-3">
        <CategoryIcon category={tool.category} />
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-lg leading-snug font-semibold wrap-anywhere">
            {tool.name}
          </h2>
          <p className="text-sm text-muted">
            {CATEGORIES[tool.category]} · {CONDITIONS[tool.condition]}
          </p>
          <div className="mt-2">
            <Availability tool={tool} />
          </div>
        </div>
      </div>
      <p className="mt-3 line-clamp-3 wrap-anywhere">{tool.description}</p>
      {/* Pinned to the bottom so owners and buttons line up across a row. */}
      <div className="mt-auto pt-4">
        <p className="flex flex-wrap items-center gap-2 text-sm">
          {tool.isMine ? (
            <span className="font-semibold text-pine">Your listing</span>
          ) : (
            <span>Lent by {tool.ownerName}</span>
          )}
          {tool.trustedLender && (
            <Badge tone="good">
              <ShieldCheck aria-hidden className="size-3.5" />
              Trusted Lender
            </Badge>
          )}
        </p>
        {tool.booked.length > 0 && (
          <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted">
            <CalendarDays aria-hidden className="size-3.5" />
            Booked:
            {tool.booked.map((b) => (
              <span
                key={b.startDate}
                className="rounded bg-board px-1.5 py-0.5 font-semibold"
              >
                {formatRange(b)}
              </span>
            ))}
          </p>
        )}
        <div className="pt-4">
          {sent ? (
            <p
              role="status"
              className="rounded-lg bg-pine-soft px-3 py-2 text-sm font-semibold text-pine"
            >
              Request sent to {tool.ownerName}.{" "}
              <Link href="/dashboard/requests" className="underline">
                Track it in My requests
              </Link>
            </p>
          ) : open ? (
            <RequestForm
              tool={tool}
              onCancel={() => setOpen(false)}
              onSent={() => setSent(true)}
            />
          ) : (
            !tool.isMine && (
              <button
                className="btn w-full sm:w-auto"
                onClick={() => setOpen(true)}
              >
                Request to borrow
              </button>
            )
          )}
        </div>
      </div>
    </li>
  );
}

/**
 * Checks dates while they're being picked, so a clash is explained (and the
 * button disabled) before anything is sent. Convex still makes the final call.
 */
function RequestForm({
  tool,
  onCancel,
  onSent,
}: {
  tool: Tool;
  onCancel: () => void;
  onSent: () => void;
}) {
  const [dates, setDates] = useState(() => suggestDates(tool.booked));
  const request = useMutation(api.loans.request);
  const { run, busy, message } = useAction();

  const backwards = dates.endDate < dates.startDate;
  const tooLong = !backwards && loanLength(dates) > 30;
  const clash = !backwards ? findClash(tool.booked, dates) : undefined;
  const problem = backwards
    ? "The end date is before the start date."
    : tooLong
      ? "Loans can be at most 30 days."
      : clash
        ? `Already booked ${formatRange(clash)}. Try other dates.`
        : null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (problem) return;
    const ok = await run(
      () => request({ toolId: tool._id, ...dates }),
      `Request sent. ${tool.ownerName} will get an email.`,
    );
    if (ok) onSent();
  };

  return (
    <form
      onSubmit={submit}
      className="rounded-lg border border-line bg-white p-4"
    >
      <div className="grid gap-3 min-[420px]:grid-cols-2 md:grid-cols-1 xl:grid-cols-2">
        <label className="label">
          From
          <input
            className="field"
            type="date"
            required
            min={localDate()}
            value={dates.startDate}
            onChange={(e) => setDates({ ...dates, startDate: e.target.value })}
          />
        </label>
        <label className="label">
          Until
          <input
            className="field"
            type="date"
            required
            min={dates.startDate}
            value={dates.endDate}
            onChange={(e) => setDates({ ...dates, endDate: e.target.value })}
          />
        </label>
      </div>
      <p
        aria-live="polite"
        className={`mt-3 flex items-center gap-2 text-sm ${problem ? "font-semibold text-stamp" : "text-muted"}`}
      >
        {problem ? (
          <>
            <AlertTriangle aria-hidden className="size-4 shrink-0" />
            {problem}
          </>
        ) : (
          `${plural(loanLength(dates), "day")}, ${formatDay(dates.startDate)} → ${formatDay(dates.endDate)}. ${tool.ownerName} gets an email to approve or decline.`
        )}
      </p>
      {message}
      <div className="mt-4 flex gap-2">
        <button className="btn btn-primary" disabled={busy || Boolean(problem)}>
          {busy ? "Sending…" : "Send request"}
        </button>
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
