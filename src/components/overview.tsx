"use client";

import { useQuery } from "convex/react";
import { ArrowRight, PartyPopper, Plus, Search } from "lucide-react";
import Link from "next/link";
import { api } from "@convex/_generated/api";
import { LenderActions, LoanCard, type Loan } from "./loans";
import { SectionTitle, Skeleton } from "./ui";

/**
 * People usually open LendLoop because an email told them something happened.
 * So Home answers "what do I need to do?" before anything else.
 */
export function Overview() {
  const me = useQuery(api.users.me);
  const incoming = useQuery(api.loans.incoming);
  const mine = useQuery(api.loans.myRequests);

  if (!incoming || !mine) return <Skeleton />;

  const toAnswer = incoming.filter((l) => l.status === "requested");
  const lentOverdue = incoming.filter((l) => l.overdue);
  const borrowedOverdue = mine.filter((l) => l.overdue);
  const borrowing = mine.filter((l) => l.status === "approved" && !l.overdue);
  const lending = incoming.filter((l) => l.status === "approved" && !l.overdue);
  const waitingOnOthers = mine.filter((l) => l.status === "requested");
  const attention = toAnswer.length + lentOverdue.length + borrowedOverdue.length;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold sm:text-4xl">Hi {me?.name} 👋</h1>
          <p className="mt-2 text-muted">
            {attention > 0
              ? `${attention === 1 ? "One thing needs" : `${attention} things need`} your attention.`
              : "You're all caught up."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/dashboard/browse" className="btn">
            <Search aria-hidden className="size-4" />
            Find a tool
          </Link>
          <Link href="/dashboard/listings?new=1" className="btn btn-primary">
            <Plus aria-hidden className="size-4" />
            List a tool
          </Link>
        </div>
      </div>

      {attention > 0 ? (
        <>
          <SectionTitle count={attention}>Needs your attention</SectionTitle>
          <ul className="mt-4 grid items-start gap-4 lg:grid-cols-2">
            {borrowedOverdue.map((loan) => (
              <LoanCard key={loan._id} loan={loan} role="borrower">
                <Hint>Please return it, or email {loan.ownerName} to agree a new date.</Hint>
              </LoanCard>
            ))}
            {toAnswer.map((loan) => (
              <LoanCard key={loan._id} loan={loan} role="lender">
                <LenderActions loan={loan} />
              </LoanCard>
            ))}
            {lentOverdue.map((loan) => (
              <LoanCard key={loan._id} loan={loan} role="lender">
                <Hint>LendLoop reminds {loan.borrowerName} every day. Got it back? Mark it returned.</Hint>
                <LenderActions loan={loan} />
              </LoanCard>
            ))}
          </ul>
        </>
      ) : (
        <div className="mt-8 flex items-center gap-4 rounded-xl border border-pine/20 bg-pine-soft px-5 py-4">
          <PartyPopper aria-hidden className="size-6 shrink-0 text-pine" />
          <p>
            <strong>Nothing to do right now.</strong>{" "}
            <span className="text-muted">We&rsquo;ll email you when a neighbor asks for one of your tools.</span>
          </p>
        </div>
      )}

      <Summary title="Borrowing" loans={borrowing} role="borrower" href="/dashboard/requests" empty={borrowedOverdue.length ? "Nothing else. The late one is above." : "Nothing borrowed right now."} />
      <Summary title="Lent out" loans={lending} role="lender" href="/dashboard/incoming" empty={lentOverdue.length ? "Nothing else is out. The late one is above." : "None of your tools are out right now."} />
      {waitingOnOthers.length > 0 && (
        <Summary title="Waiting for a lender" loans={waitingOnOthers} role="borrower" href="/dashboard/requests" empty="" />
      )}
    </>
  );
}

const Hint = ({ children }: { children: React.ReactNode }) => (
  <p className="mt-4 rounded-lg bg-stamp-soft px-3 py-2 text-sm font-semibold text-stamp">{children}</p>
);

function Summary({
  title,
  loans,
  role,
  href,
  empty,
}: {
  title: string;
  loans: Loan[];
  role: "borrower" | "lender";
  href: string;
  empty: string;
}) {
  return (
    <section>
      <div className="flex items-end justify-between">
        <SectionTitle count={loans.length}>{title}</SectionTitle>
        <Link href={href} className="flex items-center gap-1 text-sm font-semibold text-pine hover:underline">
          See all <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
      {loans.length === 0 ? (
        <p className="mt-3 text-muted">{empty}</p>
      ) : (
        <ul className="mt-4 grid items-start gap-4 lg:grid-cols-2">
          {loans.slice(0, 4).map((loan) => (
            <LoanCard key={loan._id} loan={loan} role={role} />
          ))}
        </ul>
      )}
    </section>
  );
}
