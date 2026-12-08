import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import {
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { requireAdmin, requireUser } from "./lib/auth";
import { addDays, daysBetween, isRealDate, today } from "./lib/dates";
import { changeStatus, queueNotification } from "./lib/loans";

const MAX_LOAN_DAYS = 30;
const MAX_DAYS_AHEAD = 180;
// Every request sends an email, so cap how many one person can trigger.
const MAX_REQUESTS_PER_DAY = 20;

type Range = { startDate: string; endDate: string };

const overlaps = (a: Range, b: Range) =>
  a.startDate <= b.endDate && b.startDate <= a.endDate;

async function assertFree(ctx: MutationCtx, toolId: Id<"tools">, range: Range) {
  const approved = await ctx.db
    .query("loans")
    .withIndex("by_tool_status", (q) =>
      q.eq("toolId", toolId).eq("status", "approved"),
    )
    .collect();
  const taken = approved.some((loan) => {
    // An overdue tool is still out, so it blocks dates up to today.
    const endDate = loan.endDate < today() ? today() : loan.endDate;
    return overlaps(range, { startDate: loan.startDate, endDate });
  });
  if (taken) throw new ConvexError("The tool is already booked on those dates.");
}

export const request = mutation({
  args: { toolId: v.id("tools"), startDate: v.string(), endDate: v.string() },
  returns: v.id("loans"),
  handler: async (ctx, { toolId, startDate, endDate }) => {
    const user = await requireUser(ctx);

    if (!isRealDate(startDate) || !isRealDate(endDate)) {
      throw new ConvexError("Please pick valid dates.");
    }
    // One day of slack: it may still be yesterday in the borrower's timezone.
    if (startDate < addDays(today(), -1)) {
      throw new ConvexError("The start date is in the past.");
    }
    if (startDate > addDays(today(), MAX_DAYS_AHEAD)) {
      throw new ConvexError(`You can book up to ${MAX_DAYS_AHEAD} days ahead.`);
    }
    if (endDate < startDate) {
      throw new ConvexError("The end date is before the start date.");
    }
    if (daysBetween(startDate, endDate) + 1 > MAX_LOAN_DAYS) {
      throw new ConvexError(`Loans can be at most ${MAX_LOAN_DAYS} days.`);
    }

    const tool = await ctx.db.get(toolId);
    if (!tool || tool.removed) throw new ConvexError("Listing not found.");
    if (tool.ownerId === user._id) {
      throw new ConvexError("You can't borrow your own tool.");
    }

    const recent = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) =>
        q
          .eq("borrowerId", user._id)
          .gt("_creationTime", Date.now() - 24 * 60 * 60 * 1000),
      )
      .take(MAX_REQUESTS_PER_DAY);
    if (recent.length >= MAX_REQUESTS_PER_DAY) {
      throw new ConvexError("Too many requests today. Try again tomorrow.");
    }

    const waiting = await ctx.db
      .query("loans")
      .withIndex("by_tool_status", (q) =>
        q.eq("toolId", toolId).eq("status", "requested"),
      )
      .collect();
    if (waiting.some((l) => l.borrowerId === user._id)) {
      throw new ConvexError("You already have a pending request for this tool.");
    }
    await assertFree(ctx, toolId, { startDate, endDate });

    const loan = {
      toolId,
      ownerId: tool.ownerId,
      borrowerId: user._id,
      startDate,
      endDate,
      status: "requested" as const,
    };
    const _id = await ctx.db.insert("loans", loan);
    await queueNotification(ctx, { _id, ...loan }, "requested");
    return _id;
  },
});

async function requireLoan(
  ctx: MutationCtx,
  loanId: Id<"loans">,
  party: "ownerId" | "borrowerId",
  status: Doc<"loans">["status"],
) {
  const user = await requireUser(ctx);
  const loan = await ctx.db.get(loanId);
  // Same message for "missing" and "not yours", so ids can't be probed.
  if (!loan || loan[party] !== user._id) {
    throw new ConvexError("Loan not found.");
  }
  if (loan.status !== status) {
    throw new ConvexError(`This loan is already ${loan.status}.`);
  }
  return loan;
}

/** Lender only. */
export const respond = mutation({
  args: {
    loanId: v.id("loans"),
    decision: v.union(v.literal("approved"), v.literal("declined")),
  },
  returns: v.null(),
  handler: async (ctx, { loanId, decision }) => {
    const loan = await requireLoan(ctx, loanId, "ownerId", "requested");
    if (decision === "declined") {
      await changeStatus(ctx, loan, "declined");
      return null;
    }

    if (loan.endDate < today()) {
      throw new ConvexError("Those dates have passed. Decline it instead.");
    }
    // Convex mutations are serializable transactions, so two approvals for
    // the same dates can't both pass this check.
    await assertFree(ctx, loan.toolId, loan);
    await changeStatus(ctx, loan, "approved");

    const waiting = await ctx.db
      .query("loans")
      .withIndex("by_tool_status", (q) =>
        q.eq("toolId", loan.toolId).eq("status", "requested"),
      )
      .collect();
    for (const other of waiting) {
      if (overlaps(other, loan)) await changeStatus(ctx, other, "declined");
    }
    return null;
  },
});

/** Borrower only, while the request is still waiting. */
export const cancel = mutation({
  args: { loanId: v.id("loans") },
  returns: v.null(),
  handler: async (ctx, { loanId }) => {
    const loan = await requireLoan(ctx, loanId, "borrowerId", "requested");
    await changeStatus(ctx, loan, "cancelled");
    return null;
  },
});

/** Lender only: the person who gets the tool back confirms it is back. */
export const markReturned = mutation({
  args: { loanId: v.id("loans") },
  returns: v.null(),
  handler: async (ctx, { loanId }) => {
    const loan = await requireLoan(ctx, loanId, "ownerId", "approved");
    await changeStatus(ctx, loan, "returned");
    return null;
  },
});

async function describe(ctx: QueryCtx, loan: Doc<"loans">) {
  const [tool, owner, borrower, events] = await Promise.all([
    ctx.db.get(loan.toolId),
    ctx.db.get(loan.ownerId),
    ctx.db.get(loan.borrowerId),
    ctx.db
      .query("automationEvents")
      .withIndex("by_loan", (q) => q.eq("loanId", loan._id))
      .order("desc")
      .take(3),
  ]);
  return {
    view: {
      _id: loan._id,
      toolName: tool?.name ?? "Removed tool",
      ownerName: owner?.name ?? "Former neighbor",
      borrowerName: borrower?.name ?? "Former neighbor",
      startDate: loan.startDate,
      endDate: loan.endDate,
      status: loan.status,
      overdue: loan.status === "approved" && loan.endDate < today(),
      activity: events.map((e) => ({
        _id: e._id,
        kind: e.kind,
        loanStatus: e.loanStatus,
        status: e.status,
        at: e.updatedAt,
      })),
    },
    owner,
    borrower,
  };
}

/** Emails are shared only between the two parties, only while on loan. */
const contact = (loan: Doc<"loans">, other: Doc<"users"> | null) =>
  loan.status === "approved" ? (other?.email ?? null) : null;

export const myRequests = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
      .order("desc")
      .take(100);
    return await Promise.all(
      loans.map(async (loan) => {
        const { view, owner } = await describe(ctx, loan);
        return { ...view, contactEmail: contact(loan, owner) };
      }),
    );
  },
});

export const incoming = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .order("desc")
      .take(100);
    return await Promise.all(
      loans.map(async (loan) => {
        const { view, borrower } = await describe(ctx, loan);
        return { ...view, contactEmail: contact(loan, borrower) };
      }),
    );
  },
});

export const listAll = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const loans = await ctx.db.query("loans").order("desc").take(200);
    return await Promise.all(
      loans.map(async (loan) => (await describe(ctx, loan)).view),
    );
  },
});
