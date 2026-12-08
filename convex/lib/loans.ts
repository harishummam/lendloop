import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

type Status = Doc<"loans">["status"];

/**
 * Queues the notification in the same transaction as the loan change: either
 * both are saved or neither is, so a status change can't lose its message.
 */
export async function queueNotification(
  ctx: MutationCtx,
  loan: Pick<Doc<"loans">, "_id" | "ownerId" | "borrowerId">,
  status: Status,
): Promise<Id<"automationEvents">> {
  // Lenders hear about what borrowers do, and the other way round.
  const toLender = status === "requested" || status === "cancelled";
  const eventId = await ctx.db.insert("automationEvents", {
    key: `notification:${loan._id}:${status}`,
    loanId: loan._id,
    kind: "notification",
    loanStatus: status,
    recipientId: toLender ? loan.ownerId : loan.borrowerId,
    status: "pending",
    updatedAt: Date.now(),
  });
  await ctx.scheduler.runAfter(0, internal.webhook.deliver, {
    eventId,
    attempt: 1,
  });
  return eventId;
}

export async function changeStatus(
  ctx: MutationCtx,
  loan: Doc<"loans">,
  status: Exclude<Status, "requested">,
) {
  await ctx.db.patch(loan._id, {
    status,
    ...(status === "returned" ? { returnedAt: Date.now() } : {}),
  });
  await queueNotification(ctx, loan, status);
}
