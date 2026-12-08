"use client";

import { useMutation, useQuery } from "convex/react";
import type { ReactNode } from "react";
import { api } from "@convex/_generated/api";
import { timeAgo } from "@/lib/labels";
import { LoanCard, eventLabel } from "./loans";
import { Badge, Empty, Loading, useAction } from "./ui";

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mt-8">
    <h2 className="font-display text-2xl font-bold">{title}</h2>
    {children}
  </section>
);

export function Admin() {
  return (
    <>
      <Section title="Automation health">
        <Health />
      </Section>
      <Section title="Neighbors">
        <Neighbors />
      </Section>
      <Section title="Listings">
        <Listings />
      </Section>
      <Section title="All loans">
        <AllLoans />
      </Section>
    </>
  );
}

function Health() {
  const health = useQuery(api.automation.health);
  const retry = useMutation(api.automation.retry);
  const { run, busy, message } = useAction();
  if (!health) return <Loading />;
  if (health.problems.length === 0 && health.errors.length === 0) {
    return <Empty>All messages went out. No failed n8n runs.</Empty>;
  }
  return (
    <div className="card mt-5">
      <ul className="divide-y divide-line">
        {health.problems.map((p) => (
          <li key={p._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <span>
              {eventLabel(p)} for {p.toolName}{" "}
              <span className="text-sm text-muted">{timeAgo(p.at)}</span>
            </span>
            <span className="flex items-center gap-3">
              <Badge tone="bad">
                {p.status === "failed" ? "Not sent" : "May have been sent"}
              </Badge>
              {p.kind === "notification" && (
                <button
                  className="btn"
                  disabled={busy}
                  onClick={() => run(() => retry({ eventId: p._id }))}
                >
                  Send again
                </button>
              )}
            </span>
          </li>
        ))}
        {health.errors.map((e) => (
          <li key={e._id} className="py-3 text-sm">
            n8n run {e.executionId} of &ldquo;{e.workflow}&rdquo; failed at &ldquo;{e.node}
            &rdquo; {timeAgo(e._creationTime)}
          </li>
        ))}
      </ul>
      {message}
    </div>
  );
}

function Neighbors() {
  const users = useQuery(api.users.list);
  const setTrusted = useMutation(api.users.setTrustedLender);
  const { run, busy, message } = useAction();
  if (!users) return <Loading />;
  return (
    <div className="card mt-5">
      <ul className="divide-y divide-line">
        {users.map((user) => (
          <li key={user._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <span className="flex items-center gap-2">
              {user.name}
              {user.role === "admin" && <Badge>Admin</Badge>}
              {user.trustedLender && <Badge tone="good">Trusted Lender</Badge>}
            </span>
            <button
              className="btn"
              disabled={busy}
              onClick={() =>
                run(() => setTrusted({ userId: user._id, trusted: !user.trustedLender }))
              }
            >
              {user.trustedLender ? "Remove trust" : "Mark as trusted"}
            </button>
          </li>
        ))}
      </ul>
      {message}
    </div>
  );
}

function Listings() {
  const tools = useQuery(api.tools.list, {});
  const remove = useMutation(api.tools.remove);
  const { run, busy, message } = useAction();
  if (!tools) return <Loading />;
  if (tools.length === 0) return <Empty>No listings.</Empty>;
  return (
    <div className="card mt-5">
      <ul className="divide-y divide-line">
        {tools.map((tool) => (
          <li key={tool._id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <span className="wrap-anywhere">
              {tool.name} <span className="text-sm text-muted">from {tool.ownerName}</span>
            </span>
            <button
              className="btn btn-danger"
              disabled={busy}
              onClick={() => {
                if (confirm(`Remove "${tool.name}" for everyone?`)) {
                  void run(() => remove({ toolId: tool._id }));
                }
              }}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      {message}
    </div>
  );
}

function AllLoans() {
  const loans = useQuery(api.loans.listAll);
  if (!loans) return <Loading />;
  if (loans.length === 0) return <Empty>No loans yet.</Empty>;
  return (
    <ul className="mt-5 grid gap-4">
      {loans.map((loan) => (
        <LoanCard
          key={loan._id}
          loan={loan}
          who={`${loan.ownerName} to ${loan.borrowerName}`}
        />
      ))}
    </ul>
  );
}
