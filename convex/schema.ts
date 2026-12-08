import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import {
  category,
  condition,
  eventKind,
  eventStatus,
  loanStatus,
  role,
} from "./lib/validators";

export default defineSchema({
  users: defineTable({
    // Stable "issuer|subject" identifier taken from the verified Clerk JWT.
    tokenIdentifier: v.string(),
    name: v.string(),
    email: v.string(),
    role,
    trustedLender: v.boolean(),
  }).index("by_token", ["tokenIdentifier"]),

  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category,
    condition,
    description: v.string(),
    // Soft delete, so loan history survives a removed listing.
    removed: v.boolean(),
  })
    .index("by_owner", ["ownerId", "removed"])
    .index("by_removed", ["removed"])
    .index("by_category", ["removed", "category"]),

  loans: defineTable({
    toolId: v.id("tools"),
    ownerId: v.id("users"),
    borrowerId: v.id("users"),
    // Inclusive calendar dates, "YYYY-MM-DD". They sort correctly as strings.
    startDate: v.string(),
    endDate: v.string(),
    status: loanStatus,
    returnedAt: v.optional(v.number()),
  })
    .index("by_tool_status", ["toolId", "status"])
    .index("by_borrower", ["borrowerId"])
    .index("by_owner", ["ownerId"])
    .index("by_status_end", ["status", "endDate"]),

  // One row per message we intend to send. `key` is the idempotency key.
  automationEvents: defineTable({
    key: v.string(),
    loanId: v.id("loans"),
    kind: eventKind,
    loanStatus,
    recipientId: v.id("users"),
    status: eventStatus,
    // The n8n execution that currently owns this event.
    claimId: v.optional(v.string()),
    updatedAt: v.number(),
  })
    .index("by_key", ["key"])
    .index("by_loan", ["loanId"])
    .index("by_claim", ["claimId"])
    .index("by_status", ["status", "updatedAt"]),

  // Failed n8n executions, reported by the error workflow. No message content.
  automationErrors: defineTable({
    executionId: v.string(),
    workflow: v.string(),
    node: v.string(),
  }).index("by_execution", ["executionId"]),
});
