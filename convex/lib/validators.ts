import { v } from "convex/values";

export const role = v.union(v.literal("admin"), v.literal("user"));

export const category = v.union(
  v.literal("power_tools"),
  v.literal("hand_tools"),
  v.literal("garden"),
  v.literal("kitchen"),
  v.literal("camping"),
  v.literal("other"),
);

export const condition = v.union(
  v.literal("like_new"),
  v.literal("good"),
  v.literal("worn"),
);

export const loanStatus = v.union(
  v.literal("requested"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("cancelled"),
  v.literal("returned"),
);

export const eventKind = v.union(
  v.literal("notification"),
  v.literal("overdue_reminder"),
);

/**
 * pending  -> waiting for an n8n execution to pick it up
 * claimed  -> one execution owns it and is sending
 * sent     -> confirmed sent (final)
 * failed   -> definitely not sent, safe to retry
 * stalled  -> outcome unknown, so never retried automatically
 */
export const eventStatus = v.union(
  v.literal("pending"),
  v.literal("claimed"),
  v.literal("sent"),
  v.literal("failed"),
  v.literal("stalled"),
);
