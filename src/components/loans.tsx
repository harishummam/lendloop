"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import type { ReactNode } from "react";
import { api } from "@convex/_generated/api";
import { formatRange, timeAgo } from "@/lib/labels";
import { Badge, Empty, Loading, useAction } from "./ui";

type Loan = FunctionReturnType<typeof api.loans.listAll>[number] & {
  contactEmail?: string | null;
};

const STATUS = {
  requested: { label: "Waiting for an answer", tone: "wait" },
  approved: { label: "Approved", tone: "good" },
  declined: { label: "Declined", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  returned: { label: "Returned", tone: "neutral" },
} as const;

const EVENT_STATUS = {
  pending: "queued",
  claimed: "sending",
  sent: "sent",
  failed: "not sent",
  stalled: "delivery unconfirmed",
};

const NOTICE = {
  requested: "Request email",
  approved: "Approval email",
  declined: "Decline email",
  cancelled: "Cancellation email",
  returned: "Return email",
};

export const eventLabel = (e: Pick<Loan["activity"][number], "kind" | "loanStatus">) =>
  e.kind === "overdue_reminder" ? "Overdue reminder" : NOTICE[e.loanStatus];

export function LoanCard({
  loan,
  who,
  children,
}: {
  loan: Loan;
  who: string;
  children?: ReactNode;
}) {
  const status = STATUS[loan.status];
  return (
    <li className="card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold wrap-anywhere">{loan.toolName}</h2>
          <p className="mt-1 text-sm text-muted">
            {formatRange(loan)}, {who}
          </p>
        </div>
        {loan.overdue ? (
          <Badge tone="bad">Overdue</Badge>
        ) : (
          <Badge tone={status.tone}>{status.label}</Badge>
        )}
      </div>
      {loan.contactEmail && (
        <p className="mt-3 text-sm wrap-anywhere">
          Arrange the handover:{" "}
          <a className="font-semibold underline" href={`mailto:${loan.contactEmail}`}>
            {loan.contactEmail}
          </a>
        </p>
      )}
      {children}
      {loan.activity.length > 0 && (
        <ul
          aria-label="Automation activity"
          className="mt-4 border-t border-line pt-3 text-sm text-muted"
        >
          {loan.activity.map((e) => (
            <li key={e._id}>
              {eventLabel(e)}: {EVENT_STATUS[e.status]}, {timeAgo(e.at)}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

export function MyRequests() {
  const loans = useQuery(api.loans.myRequests);
  if (!loans) return <Loading />;
  if (loans.length === 0) {
    return <Empty>You haven&rsquo;t asked to borrow anything yet.</Empty>;
  }
  return (
    <ul className="mt-5 grid gap-4">
      {loans.map((loan) => (
        <LoanCard key={loan._id} loan={loan} who={`from ${loan.ownerName}`}>
          {loan.status === "requested" && <CancelButton loan={loan} />}
        </LoanCard>
      ))}
    </ul>
  );
}

function CancelButton({ loan }: { loan: Loan }) {
  const cancel = useMutation(api.loans.cancel);
  const { run, busy, message } = useAction();
  return (
    <>
      {message}
      <button
        className="btn mt-4"
        disabled={busy}
        onClick={() => run(() => cancel({ loanId: loan._id }))}
      >
        Cancel request
      </button>
    </>
  );
}

export function Incoming() {
  const loans = useQuery(api.loans.incoming);
  if (!loans) return <Loading />;
  if (loans.length === 0) {
    return <Empty>No one has asked to borrow your tools yet.</Empty>;
  }
  return (
    <ul className="mt-5 grid gap-4">
      {loans.map((loan) => (
        <LoanCard key={loan._id} loan={loan} who={`to ${loan.borrowerName}`}>
          <LenderActions loan={loan} />
        </LoanCard>
      ))}
    </ul>
  );
}

function LenderActions({ loan }: { loan: Loan }) {
  const respond = useMutation(api.loans.respond);
  const markReturned = useMutation(api.loans.markReturned);
  const { run, busy, message } = useAction();
  const loanId = loan._id;
  if (loan.status !== "requested" && loan.status !== "approved") return null;
  return (
    <>
      {message}
      <div className="mt-4 flex gap-2">
        {loan.status === "requested" ? (
          <>
            <button
              className="btn btn-primary"
              disabled={busy}
              onClick={() => run(() => respond({ loanId, decision: "approved" }))}
            >
              Approve
            </button>
            <button
              className="btn"
              disabled={busy}
              onClick={() => run(() => respond({ loanId, decision: "declined" }))}
            >
              Decline
            </button>
          </>
        ) : (
          <button
            className="btn btn-primary"
            disabled={busy}
            onClick={() => run(() => markReturned({ loanId }))}
          >
            Mark as returned
          </button>
        )}
      </div>
    </>
  );
}
