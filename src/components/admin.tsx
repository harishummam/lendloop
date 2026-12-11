"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { CheckCircle2, ShieldCheck, Trash2, TriangleAlert } from "lucide-react";
import { useState, type ReactNode } from "react";
import { api } from "@convex/_generated/api";
import { formatRange, timeAgo } from "@/lib/labels";
import { CategoryIcon } from "./icons";
import { STATUS_LABEL, eventLabel, type Loan } from "./loans";
import { PageHeader } from "./shell";
import { Badge, ConfirmButton, Empty, SectionTitle, Skeleton, useAction } from "./ui";

export function Admin() {
  const me = useQuery(api.users.me);
  if (me && me.role !== "admin") {
    // Convex refuses the data anyway; this just explains it.
    return <Empty icon={<ShieldCheck className="size-5" />} title="Admins only" />;
  }
  return <AdminPanel />;
}

function AdminPanel() {
  const health = useQuery(api.automation.health);
  const users = useQuery(api.users.list);
  const tools = useQuery(api.tools.list, {});
  const loans = useQuery(api.loans.listAll);
  if (!health || !users || !tools || !loans) return <Skeleton />;

  const problems = health.problems.length + health.errors.length;
  return (
    <>
      <PageHeader title="Admin" intro="Keep the board healthy: check message delivery, vouch for reliable lenders, and remove listings that don't belong." />

      <dl className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Neighbors" value={users.length} />
        <Stat label="Listings" value={tools.length} />
        <Stat label="Active loans" value={loans.filter((l) => l.status === "approved").length} />
        <Stat label="Overdue" value={loans.filter((l) => l.overdue).length} alert />
        <Stat label="Delivery problems" value={problems} alert />
      </dl>

      <SectionTitle count={problems}>Message delivery</SectionTitle>
      <Health health={health} />

      <SectionTitle count={loans.length}>Loans</SectionTitle>
      <Loans loans={loans} />

      <SectionTitle count={users.length}>Neighbors</SectionTitle>
      <Neighbors users={users} />

      <SectionTitle count={tools.length}>Listings</SectionTitle>
      <Listings tools={tools} />
    </>
  );
}

function Stat({ label, value, alert }: { label: string; value: number; alert?: boolean }) {
  const bad = alert && value > 0;
  return (
    <div className={`rounded-xl border p-4 ${bad ? "border-stamp/40 bg-stamp-soft" : "border-line bg-card"}`}>
      <dt className={`text-sm font-semibold ${bad ? "text-stamp" : "text-muted"}`}>{label}</dt>
      <dd className={`mt-1 font-display text-3xl font-bold ${bad ? "text-stamp" : ""}`}>{value}</dd>
    </div>
  );
}

const Panel = ({ children }: { children: ReactNode }) => (
  <div className="card mt-4 overflow-x-auto p-0">{children}</div>
);

function Health({ health }: { health: FunctionReturnType<typeof api.automation.health> }) {
  const retry = useMutation(api.automation.retry);
  const { run, busy, message } = useAction();
  if (health.problems.length === 0 && health.errors.length === 0) {
    return (
      <p className="mt-4 flex items-center gap-3 rounded-xl border border-pine/20 bg-pine-soft px-5 py-4">
        <CheckCircle2 aria-hidden className="size-5 text-pine" />
        All messages went out, and no n8n runs failed.
      </p>
    );
  }
  return (
    <Panel>
      <ul className="divide-y divide-line">
        {health.problems.map((p) => (
          <li key={p._id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
            <span className="flex items-center gap-3">
              <TriangleAlert aria-hidden className="size-5 shrink-0 text-stamp" />
              <span>
                {eventLabel(p)} for <strong>{p.toolName}</strong>
                <span className="block text-sm text-muted">
                  {p.status === "failed"
                    ? "Not sent. Safe to send again."
                    : "May have been sent. Check before resending."}{" "}
                  {timeAgo(p.at)}
                </span>
              </span>
            </span>
            {p.kind === "notification" ? (
              <button className="btn" disabled={busy} onClick={() => run(() => retry({ eventId: p._id }), "Queued to send again")}>
                Send again
              </button>
            ) : (
              <span className="text-sm text-muted">Tomorrow&rsquo;s run sends a new reminder</span>
            )}
          </li>
        ))}
        {health.errors.map((e) => (
          <li key={e._id} className="flex items-center gap-3 px-5 py-3 text-sm">
            <TriangleAlert aria-hidden className="size-5 shrink-0 text-muted" />
            <span>
              n8n run {e.executionId} of &ldquo;{e.workflow}&rdquo; failed at &ldquo;{e.node}&rdquo;
              <span className="block text-muted">{timeAgo(e._creationTime)}. Open it in n8n&rsquo;s Executions list.</span>
            </span>
          </li>
        ))}
      </ul>
      <div className="px-5 pb-3">{message}</div>
    </Panel>
  );
}

const FILTERS = {
  all: { label: "All", match: () => true },
  waiting: { label: "Waiting", match: (l: Loan) => l.status === "requested" },
  active: { label: "Active", match: (l: Loan) => l.status === "approved" },
  overdue: { label: "Overdue", match: (l: Loan) => l.overdue },
  closed: { label: "Closed", match: (l: Loan) => !["requested", "approved"].includes(l.status) },
};

/** A table, not cards: admins scan many loans at once. */
function Loans({ loans }: { loans: Loan[] }) {
  const [filter, setFilter] = useState<keyof typeof FILTERS>("all");
  const shown = loans.filter(FILTERS[filter].match);
  return (
    <>
      <div role="group" aria-label="Filter loans" className="mt-4 flex flex-wrap gap-2">
        {(Object.keys(FILTERS) as (keyof typeof FILTERS)[]).map((key) => (
          <button key={key} className="chip" aria-pressed={filter === key} onClick={() => setFilter(key)}>
            {FILTERS[key].label} <span className="opacity-70">{loans.filter(FILTERS[key].match).length}</span>
          </button>
        ))}
      </div>
      <Panel>
        {shown.length === 0 ? (
          <p className="px-5 py-4 text-muted">No loans here.</p>
        ) : (
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="border-b border-line text-xs tracking-wide text-muted uppercase">
              <tr>
                <th className="px-5 py-3 font-semibold">Tool</th>
                <th className="px-3 py-3 font-semibold">Lender → borrower</th>
                <th className="px-3 py-3 font-semibold">Dates</th>
                <th className="px-3 py-3 font-semibold">Status</th>
                <th className="px-5 py-3 font-semibold">Last email</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {shown.map((l) => (
                <tr key={l._id}>
                  <td className="px-5 py-3 font-semibold">{l.toolName}</td>
                  <td className="px-3 py-3">
                    {l.ownerName} → {l.borrowerName}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">{formatRange(l)}</td>
                  <td className="px-3 py-3">
                    {l.overdue ? (
                      <Badge tone="bad">Overdue</Badge>
                    ) : (
                      <Badge tone={l.status === "requested" ? "wait" : l.status === "approved" ? "good" : "neutral"}>
                        {STATUS_LABEL[l.status]}
                      </Badge>
                    )}
                  </td>
                  <td className="px-5 py-3 text-muted">
                    {l.activity[0] ? `${eventLabel(l.activity[0])}, ${l.activity[0].status}` : "None"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </>
  );
}

function Neighbors({ users }: { users: FunctionReturnType<typeof api.users.list> }) {
  const setTrusted = useMutation(api.users.setTrustedLender);
  const { run, busy, message } = useAction();
  return (
    <Panel>
      <p className="border-b border-line px-5 py-3 text-sm text-muted">
        A Trusted Lender badge shows on all their listings. Give it to neighbors with a good track record.
      </p>
      <ul className="divide-y divide-line">
        {users.map((user) => (
          <li key={user._id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
            <span className="flex items-center gap-2">
              {user.name}
              {user.role === "admin" && <Badge>Admin</Badge>}
              {user.trustedLender && (
                <Badge tone="good">
                  <ShieldCheck aria-hidden className="size-3.5" />
                  Trusted Lender
                </Badge>
              )}
            </span>
            <button
              className="btn"
              disabled={busy}
              onClick={() =>
                run(
                  () => setTrusted({ userId: user._id, trusted: !user.trustedLender }),
                  user.trustedLender ? `${user.name} is no longer a Trusted Lender` : `${user.name} is now a Trusted Lender`,
                )
              }
            >
              {user.trustedLender ? "Remove badge" : "Mark as trusted"}
            </button>
          </li>
        ))}
      </ul>
      <div className="px-5 pb-3">{message}</div>
    </Panel>
  );
}

function Listings({ tools }: { tools: FunctionReturnType<typeof api.tools.list> }) {
  const remove = useMutation(api.tools.remove);
  return (
    <Panel>
      <ul className="divide-y divide-line">
        {tools.map((tool) => (
          <li key={tool._id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
            <span className="flex min-w-0 items-center gap-3">
              <CategoryIcon category={tool.category} size="sm" />
              <span className="wrap-anywhere">
                {tool.name} <span className="text-sm text-muted">from {tool.ownerName}</span>
              </span>
            </span>
            <ConfirmButton
              danger
              label={
                <>
                  <Trash2 aria-hidden className="size-4" />
                  Remove
                </>
              }
              title={`Remove "${tool.name}" for everyone?`}
              body={`${tool.ownerName}'s listing disappears from the board and waiting requests are declined. An approved loan stays open until the tool is returned.`}
              confirmLabel="Remove listing"
              success="Listing removed"
              onConfirm={() => remove({ toolId: tool._id })}
            />
          </li>
        ))}
      </ul>
    </Panel>
  );
}
