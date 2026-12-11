"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Check, Clock, History, Inbox, Mail, Send } from "lucide-react";
import type { ReactNode } from "react";
import { api } from "@convex/_generated/api";
import { formatDay, plural, timeAgo } from "@/lib/labels";
import { dueInfo, loanLength } from "@/lib/loans";
import { localDate } from "@/lib/labels";
import { PageHeader } from "./shell";
import { Badge, ConfirmButton, Empty, SectionTitle, Skeleton, useAction } from "./ui";

export type Loan = FunctionReturnType<typeof api.loans.listAll>[number] & {
  contactEmail?: string | null;
};
type Activity = Loan["activity"][number];

/* ---------- Words for statuses ---------- */

const NOTICE = {
  requested: "Request email",
  approved: "Approval email",
  declined: "Decline email",
  cancelled: "Cancellation email",
  returned: "Return email",
};

export const eventLabel = (e: Pick<Activity, "kind" | "loanStatus">) =>
  e.kind === "overdue_reminder" ? "Overdue reminder" : NOTICE[e.loanStatus];

const EVENT_STATUS = {
  pending: "queued",
  claimed: "sending",
  sent: "sent",
  failed: "not sent",
  stalled: "delivery unconfirmed",
};

export const STATUS_LABEL = {
  requested: "Waiting for an answer",
  approved: "Approved",
  declined: "Declined",
  cancelled: "Cancelled",
  returned: "Returned",
};

/* ---------- Progress tracker ---------- */

/**
 * Shows where a loan is and what comes next. A declined or cancelled loan
 * ends early, so its tracker is shorter instead of showing skipped steps.
 */
function Progress({ status }: { status: Loan["status"] }) {
  const steps =
    status === "declined"
      ? ["Requested", "Declined"]
      : status === "cancelled"
        ? ["Requested", "Cancelled"]
        : ["Requested", "Approved", "Returned"];
  const done = { requested: 1, approved: 2, returned: 3, declined: 2, cancelled: 2 }[status];
  return (
    <ol aria-label={`Progress: ${STATUS_LABEL[status]}`} className="mt-4 flex items-center gap-2 text-xs font-semibold">
      {steps.map((step, i) => {
        const reached = i < done;
        const ended = reached && (step === "Declined" || step === "Cancelled");
        return (
          <li key={step} className="flex items-center gap-2">
            {i > 0 && <span aria-hidden className={`h-0.5 w-5 sm:w-8 ${reached ? "bg-pine" : "bg-line"}`} />}
            <span
              aria-hidden
              className={`grid size-5 place-items-center rounded-full ${
                ended ? "bg-muted text-white" : reached ? "bg-pine text-white" : "border-2 border-line bg-card"
              }`}
            >
              {reached && <Check className="size-3" strokeWidth={3} />}
            </span>
            <span className={reached ? "text-ink" : "text-muted"}>{step}</span>
          </li>
        );
      })}
    </ol>
  );
}

/* ---------- The loan card ---------- */

/** A request nobody answered before its last day. It can only be closed now. */
const expired = (loan: Loan) => loan.status === "requested" && loan.endDate < localDate();

export function LoanCard({
  loan,
  role,
  children,
}: {
  loan: Loan;
  role: "borrower" | "lender";
  children?: ReactNode;
}) {
  const due = dueInfo(loan);
  const other = role === "borrower" ? loan.ownerName : loan.borrowerName;
  const latest = loan.activity[0];
  return (
    <li className={`card ${loan.overdue ? "border-stamp/50" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h3 className="font-display text-xl font-semibold wrap-anywhere">{loan.toolName}</h3>
          <p className="mt-0.5 text-sm text-muted">
            {role === "borrower" ? `From ${other}` : `To ${other}`} ·{" "}
            {formatDay(loan.startDate)} → {formatDay(loan.endDate)} ({plural(loanLength(loan), "day")})
          </p>
        </div>
        {due ? (
          <Badge tone={due.tone}>
            <Clock aria-hidden className="size-3.5" />
            {due.text}
          </Badge>
        ) : loan.status === "requested" ? (
          expired(loan) ? <Badge>Dates have passed</Badge> : <Badge tone="wait">{STATUS_LABEL.requested}</Badge>
        ) : null}
      </div>

      <Progress status={loan.status} />

      {loan.contactEmail && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg bg-board/70 p-3 text-sm">
          <a className="btn" href={`mailto:${loan.contactEmail}?subject=${encodeURIComponent(`LendLoop: ${loan.toolName}`)}`}>
            <Mail aria-hidden className="size-4" />
            Email {other}
          </a>
          <span className="text-muted">
            Arrange the handover. Emails are shared only while a loan is active.
          </span>
        </div>
      )}

      {children}

      {latest && (
        <details className="group mt-4 border-t border-line pt-3 text-sm">
          <summary className="cursor-pointer list-none text-muted marker:hidden hover:text-ink">
            <span className="underline decoration-line underline-offset-4 group-open:no-underline">
              {eventLabel(latest)}: {EVENT_STATUS[latest.status]}, {timeAgo(latest.at)}
            </span>
            {loan.activity.length > 1 && <span> · show all</span>}
          </summary>
          <ul aria-label="Email activity" className="mt-2 grid gap-1 text-muted">
            {loan.activity.map((e) => (
              <li key={e._id}>
                {eventLabel(e)}: {EVENT_STATUS[e.status]}, {timeAgo(e.at)}
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}

/* ---------- Grouping by stage ---------- */

/** Overdue first, then whatever is due soonest. */
const byUrgency = (a: Loan, b: Loan) =>
  Number(b.overdue) - Number(a.overdue) || a.endDate.localeCompare(b.endDate);

function Grouped({
  loans,
  render,
  waitingTitle,
  activeTitle,
}: {
  loans: Loan[];
  render: (loan: Loan) => ReactNode;
  waitingTitle: string;
  activeTitle: string;
}) {
  const waiting = loans.filter((l) => l.status === "requested");
  const active = loans.filter((l) => l.status === "approved").sort(byUrgency);
  const history = loans.filter((l) => !["requested", "approved"].includes(l.status));
  return (
    <>
      {waiting.length > 0 && (
        <>
          <SectionTitle count={waiting.length}>{waitingTitle}</SectionTitle>
          <ul className="mt-4 grid items-start gap-4 lg:grid-cols-2">{waiting.map(render)}</ul>
        </>
      )}
      {active.length > 0 && (
        <>
          <SectionTitle count={active.length}>{activeTitle}</SectionTitle>
          <ul className="mt-4 grid items-start gap-4 lg:grid-cols-2">{active.map(render)}</ul>
        </>
      )}
      {history.length > 0 && (
        // Finished loans rarely need attention, so they start folded away.
        <details className="mt-10">
          <summary className="flex cursor-pointer items-center gap-2 font-display text-xl font-bold">
            <History aria-hidden className="size-5 text-muted" />
            History
            <span className="rounded-full bg-board px-2 text-sm font-semibold text-muted">{history.length}</span>
          </summary>
          <ul className="mt-4 grid items-start gap-4 opacity-90 lg:grid-cols-2">{history.map(render)}</ul>
        </details>
      )}
    </>
  );
}

/* ---------- Borrower ---------- */

export function MyRequests() {
  const loans = useQuery(api.loans.myRequests);
  return (
    <>
      <PageHeader title="My requests" intro="Tools you've asked to borrow, and where each request stands." />
      {!loans ? (
        <Skeleton />
      ) : loans.length === 0 ? (
        <Empty
          icon={<Send className="size-5" />}
          title="You haven't asked to borrow anything yet"
          action={{ href: "/dashboard/browse", label: "Browse tools" }}
        >
          Find something on the board and pick your dates. The lender gets an email straight away.
        </Empty>
      ) : (
        <Grouped
          loans={loans}
          waitingTitle="Waiting for the lender"
          activeTitle="Borrowing now"
          render={(loan) => (
            <LoanCard key={loan._id} loan={loan} role="borrower">
              {loan.status === "requested" && (
                <>
                  {expired(loan) && (
                    <p className="mt-4 text-sm text-muted">{loan.ownerName} didn&rsquo;t answer in time. Cancel this and pick new dates.</p>
                  )}
                  <BorrowerActions loan={loan} />
                </>
              )}
            </LoanCard>
          )}
        />
      )}
    </>
  );
}

function BorrowerActions({ loan }: { loan: Loan }) {
  const cancel = useMutation(api.loans.cancel);
  const { run, busy, message } = useAction();
  return (
    <>
      {message}
      <div className="mt-4">
        <button
          className="btn"
          disabled={busy}
          onClick={() => run(() => cancel({ loanId: loan._id }), "Request cancelled")}
        >
          Cancel request
        </button>
      </div>
    </>
  );
}

/* ---------- Lender ---------- */

export function Incoming() {
  const loans = useQuery(api.loans.incoming);
  return (
    <>
      <PageHeader title="Incoming requests" intro="Neighbors who'd like to borrow your tools. Approve or decline, and mark tools returned when you get them back." />
      {!loans ? (
        <Skeleton />
      ) : loans.length === 0 ? (
        <Empty
          icon={<Inbox className="size-5" />}
          title="No requests yet"
          action={{ href: "/dashboard/listings", label: "Go to my listings" }}
        >
          When someone asks to borrow one of your tools, it appears here and you get an email.
        </Empty>
      ) : (
        <Grouped
          loans={loans}
          waitingTitle="Needs your answer"
          activeTitle="Lent out"
          render={(loan) => (
            <LoanCard key={loan._id} loan={loan} role="lender">
              <LenderActions loan={loan} />
            </LoanCard>
          )}
        />
      )}
    </>
  );
}

export function LenderActions({ loan }: { loan: Loan }) {
  const respond = useMutation(api.loans.respond);
  const markReturned = useMutation(api.loans.markReturned);
  const { run, busy, message } = useAction();
  const loanId = loan._id;

  if (expired(loan)) {
    return (
      <>
        {message}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            className="btn"
            disabled={busy}
            onClick={() => run(() => respond({ loanId, decision: "declined" }), "Request closed")}
          >
            Close request
          </button>
          <span className="text-xs text-muted">These dates have passed, so it can&rsquo;t be approved.</span>
        </div>
      </>
    );
  }
  if (loan.status === "requested") {
    return (
      <>
        {message}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            className="btn btn-primary"
            disabled={busy}
            onClick={() =>
              run(() => respond({ loanId, decision: "approved" }), `Approved. ${loan.borrowerName} will get an email.`)
            }
          >
            <Check aria-hidden className="size-4" />
            Approve
          </button>
          <button
            className="btn"
            disabled={busy}
            onClick={() =>
              run(() => respond({ loanId, decision: "declined" }), `Declined. ${loan.borrowerName} will get an email.`)
            }
          >
            Decline
          </button>
          <span className="text-xs text-muted">Approving declines other requests for the same dates.</span>
        </div>
      </>
    );
  }
  if (loan.status === "approved") {
    return (
      <div className="mt-4">
        <ConfirmButton
          label="Mark as returned"
          className="btn-primary"
          title={`Is the ${loan.toolName} back?`}
          body={`This closes the loan, frees the dates, and lets ${loan.borrowerName} know. It can't be undone.`}
          confirmLabel="Yes, it's back"
          success={`Marked returned. ${loan.borrowerName} will get an email.`}
          onConfirm={() => markReturned({ loanId })}
        />
      </div>
    );
  }
  return null;
}
