"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { ConvexError } from "convex/values";
import { useState, type FormEvent } from "react";
import { api } from "@convex/_generated/api";
import { addDays } from "@convex/lib/dates";
import {
  CATEGORIES,
  CONDITIONS,
  formatRange,
  localDate,
  type Category,
} from "@/lib/labels";
import { Badge, Empty, Loading, useAction } from "./ui";

type Tool = FunctionReturnType<typeof api.tools.list>[number];

/** The booking that clashes with these dates, if any. An overdue tool is still out today. */
const findClash = (tool: Tool, startDate: string, endDate: string) =>
  tool.booked.find((b) => {
    const until = b.endDate < localDate() ? localDate() : b.endDate;
    return startDate <= until && b.startDate <= endDate;
  });

/** Suggests the first free three days, so the form doesn't open on taken dates. */
function suggestDates(tool: Tool) {
  let start = localDate();
  let clash;
  while ((clash = findClash(tool, start, addDays(start, 2)))) {
    start = addDays(clash.endDate < start ? start : clash.endDate, 1);
  }
  return { start, end: addDays(start, 2) };
}

export function Browse() {
  const [category, setCategory] = useState<Category | "">("");
  const tools = useQuery(api.tools.list, category ? { category } : {});
  return (
    <>
      <label className="label mt-5 max-w-56">
        Category
        <select
          className="field"
          value={category}
          onChange={(e) => setCategory(e.target.value as Category | "")}
        >
          <option value="">All categories</option>
          {Object.entries(CATEGORIES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {!tools ? (
        <Loading />
      ) : tools.length === 0 ? (
        <Empty>No tools here yet. Try another category, or list one of yours.</Empty>
      ) : (
        <ul className="mt-5 grid items-start gap-4 sm:grid-cols-2">
          {tools.map((tool) => (
            <ToolCard key={tool._id} tool={tool} />
          ))}
        </ul>
      )}
    </>
  );
}

function ToolCard({ tool }: { tool: Tool }) {
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const request = useMutation(api.loans.request);
  const { run, busy, message } = useAction();

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const startDate = String(form.get("startDate"));
    const endDate = String(form.get("endDate"));
    const ok = await run(async () => {
      // Quick feedback only. Convex makes the real decision.
      const clash = findClash(tool, startDate, endDate);
      if (clash) {
        throw new ConvexError(
          `Already booked ${formatRange(clash)}. Please pick other dates.`,
        );
      }
      await request({ toolId: tool._id, startDate, endDate });
    });
    if (ok) {
      setOpen(false);
      setSent(true);
    }
  };

  const suggested = suggestDates(tool);
  return (
    <li className="card">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-display text-xl font-semibold wrap-anywhere">{tool.name}</h2>
        {tool.onLoan ? <Badge>On loan</Badge> : <Badge tone="good">Available</Badge>}
      </div>
      <p className="mt-1 text-sm text-muted">
        {CATEGORIES[tool.category]}, {CONDITIONS[tool.condition].toLowerCase()}
      </p>
      <p className="mt-3 wrap-anywhere">{tool.description}</p>
      <p className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        {tool.isMine ? "Your listing" : `From ${tool.ownerName}`}
        {tool.trustedLender && <Badge tone="good">Trusted Lender</Badge>}
      </p>
      {tool.booked.length > 0 && (
        <p className="mt-2 text-sm text-muted">
          Booked {tool.booked.map(formatRange).join(", ")}
        </p>
      )}
      {!tool.isMine && !open && !sent && (
        <button className="btn mt-4" onClick={() => setOpen(true)}>
          Request to borrow
        </button>
      )}
      {sent && !open && (
        <p role="status" className="mt-3 text-sm font-semibold text-pine">
          Request sent. You&rsquo;ll get an email when {tool.ownerName} answers.
        </p>
      )}
      {open && (
        <form onSubmit={submit} className="mt-4 border-t border-line pt-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="label">
              From
              <input className="field" type="date" name="startDate" required min={localDate()} defaultValue={suggested.start} />
            </label>
            <label className="label">
              Until
              <input className="field" type="date" name="endDate" required min={localDate()} defaultValue={suggested.end} />
            </label>
          </div>
          {message}
          <div className="mt-4 flex gap-2">
            <button className="btn btn-primary" disabled={busy}>
              Send request
            </button>
            <button type="button" className="btn" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </li>
  );
}
