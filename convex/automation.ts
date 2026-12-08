import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
  type QueryCtx,
} from "./_generated/server";
import { requireAdmin } from "./lib/auth";
import { daysBetween, today } from "./lib/dates";

const STALL_AFTER_MS = 20 * 60 * 1000;

const reminderKey = (loanId: Id<"loans">) =>
  `overdue_reminder:${loanId}:${today()}`;

const isOverdue = (loan: Doc<"loans">) =>
  loan.status === "approved" && loan.endDate < today();

async function eventByKey(ctx: QueryCtx, key: string) {
  return await ctx.db
    .query("automationEvents")
    .withIndex("by_key", (q) => q.eq("key", key))
    .unique();
}

/** Overdue loans that still need today's reminder. Ids only, no personal data. */
export const overdue = internalQuery({
  args: {},
  handler: async (ctx) => {
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_status_end", (q) =>
        q.eq("status", "approved").lt("endDate", today()),
      )
      .take(500);
    const due: { loanId: Id<"loans"> }[] = [];
    for (const loan of loans) {
      const event = await eventByKey(ctx, reminderKey(loan._id));
      if (!event || event.status === "failed") due.push({ loanId: loan._id });
    }
    return due;
  },
});

/**
 * An n8n execution must claim an event before it sends anything. The claim is
 * what prevents duplicates:
 *  - a second execution is told `claimed: false` and stops;
 *  - the same execution retrying its own call gets the same answer again.
 * Only a successful claim returns the recipient's details.
 */
export const claim = internalMutation({
  args: {
    claimId: v.string(),
    target: v.union(
      v.object({ eventId: v.string() }),
      v.object({ loanId: v.string() }),
    ),
  },
  handler: async (ctx, { claimId, target }) => {
    const no = { claimed: false as const };
    let event: Doc<"automationEvents"> | null;

    if ("eventId" in target) {
      const id = ctx.db.normalizeId("automationEvents", target.eventId);
      event = id && (await ctx.db.get(id));
      if (event?.kind !== "notification") return no;
    } else {
      const id = ctx.db.normalizeId("loans", target.loanId);
      const loan = id && (await ctx.db.get(id));
      // Re-check: the tool may have come back since the list was fetched.
      if (!loan || !isOverdue(loan)) return no;
      const key = reminderKey(loan._id);
      event = await eventByKey(ctx, key);
      if (!event) {
        const eventId = await ctx.db.insert("automationEvents", {
          key,
          loanId: loan._id,
          kind: "overdue_reminder",
          loanStatus: loan.status,
          recipientId: loan.borrowerId,
          status: "pending",
          updatedAt: Date.now(),
        });
        event = await ctx.db.get(eventId);
      }
    }
    if (!event) return no;

    const alreadyMine = event.status === "claimed" && event.claimId === claimId;
    const free = event.status === "pending" || event.status === "failed";
    if (!alreadyMine && !free) return no;

    const loan = await ctx.db.get(event.loanId);
    const tool = loan && (await ctx.db.get(loan.toolId));
    const recipient = await ctx.db.get(event.recipientId);
    if (!loan || !tool || !recipient) return no;

    if (!alreadyMine) {
      await ctx.db.patch(event._id, {
        status: "claimed",
        claimId,
        updatedAt: Date.now(),
      });
    }
    return {
      claimed: true as const,
      eventId: event._id,
      email: recipient.email,
      name: recipient.name,
      toolName: tool.name,
      loanStatus: event.loanStatus,
      startDate: loan.startDate,
      endDate: loan.endDate,
      daysOverdue: Math.max(0, daysBetween(loan.endDate, today())),
    };
  },
});

/** Idempotent write-back. Only the execution holding the claim can finish it. */
export const complete = internalMutation({
  args: {
    eventId: v.string(),
    claimId: v.string(),
    status: v.union(v.literal("sent"), v.literal("failed")),
  },
  returns: v.object({ recorded: v.boolean() }),
  handler: async (ctx, { eventId, claimId, status }) => {
    const id = ctx.db.normalizeId("automationEvents", eventId);
    const event = id && (await ctx.db.get(id));
    if (!event || event.claimId !== claimId) return { recorded: false };
    if (event.status === status) return { recorded: true };
    // A late "sent" may resolve a stalled event. "sent" itself is final.
    const open =
      event.status === "claimed" ||
      (event.status === "stalled" && status === "sent");
    if (!open) return { recorded: false };
    await ctx.db.patch(event._id, { status, updatedAt: Date.now() });
    return { recorded: true };
  },
});

/** Called by the n8n error workflow when an execution crashes. */
export const reportError = internalMutation({
  args: { executionId: v.string(), workflow: v.string(), node: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const seen = await ctx.db
      .query("automationErrors")
      .withIndex("by_execution", (q) => q.eq("executionId", args.executionId))
      .unique();
    if (!seen) await ctx.db.insert("automationErrors", args);

    // The crash may have come after the send, so don't assume it's retryable.
    const claims = await ctx.db
      .query("automationEvents")
      .withIndex("by_claim", (q) => q.eq("claimId", args.executionId))
      .collect();
    for (const event of claims) {
      if (event.status === "claimed") {
        await ctx.db.patch(event._id, {
          status: "stalled",
          updatedAt: Date.now(),
        });
      }
    }
    return null;
  },
});

/** Every webhook attempt failed. If n8n did claim it, leave that outcome alone. */
export const giveUp = internalMutation({
  args: { eventId: v.id("automationEvents") },
  returns: v.null(),
  handler: async (ctx, { eventId }) => {
    const event = await ctx.db.get(eventId);
    if (event?.status === "pending") {
      await ctx.db.patch(eventId, { status: "failed", updatedAt: Date.now() });
    }
    return null;
  },
});

/** Cron: surfaces events n8n accepted but never finished. */
export const flagStalled = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    for (const status of ["pending", "claimed"] as const) {
      const old = await ctx.db
        .query("automationEvents")
        .withIndex("by_status", (q) =>
          q.eq("status", status).lt("updatedAt", Date.now() - STALL_AFTER_MS),
        )
        .take(200);
      for (const event of old) {
        await ctx.db.patch(event._id, {
          // Never claimed means never sent, so that one is safe to retry.
          status: status === "pending" ? "failed" : "stalled",
          updatedAt: Date.now(),
        });
      }
    }
    return null;
  },
});

export const health = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const problems = [];
    for (const status of ["failed", "stalled"] as const) {
      const events = await ctx.db
        .query("automationEvents")
        .withIndex("by_status", (q) => q.eq("status", status))
        .order("desc")
        .take(25);
      for (const e of events) {
        const loan = await ctx.db.get(e.loanId);
        const tool = loan && (await ctx.db.get(loan.toolId));
        problems.push({
          _id: e._id,
          kind: e.kind,
          status,
          loanStatus: e.loanStatus,
          toolName: tool?.name ?? "Removed tool",
          at: e.updatedAt,
        });
      }
    }
    const errors = await ctx.db.query("automationErrors").order("desc").take(10);
    return { problems, errors };
  },
});

/** An admin decides whether an unsent or uncertain notification goes out again. */
export const retry = mutation({
  args: { eventId: v.id("automationEvents") },
  returns: v.null(),
  handler: async (ctx, { eventId }) => {
    await requireAdmin(ctx);
    const event = await ctx.db.get(eventId);
    if (
      event?.kind !== "notification" ||
      (event.status !== "failed" && event.status !== "stalled")
    ) {
      throw new ConvexError("Only unsent notifications can be retried.");
    }
    await ctx.db.patch(eventId, {
      status: "pending",
      claimId: undefined,
      updatedAt: Date.now(),
    });
    await ctx.scheduler.runAfter(0, internal.webhook.deliver, {
      eventId,
      attempt: 1,
    });
    return null;
  },
});
