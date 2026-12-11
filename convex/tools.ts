import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import {
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { changeStatus } from "./lib/loans";
import { requireUser } from "./lib/auth";
import { today } from "./lib/dates";
import { category, condition } from "./lib/validators";

const MAX_LISTINGS_PER_USER = 50;

const toolFields = {
  name: v.string(),
  category,
  condition,
  description: v.string(),
};

/** Collapses whitespace (including newlines, which matter in email subjects). */
function cleanText(value: string, label: string, min: number, max: number) {
  const text = value.replace(/\s+/g, " ").trim();
  if (text.length < min || text.length > max) {
    throw new ConvexError(`${label} must be ${min}-${max} characters.`);
  }
  return text;
}

function cleanFields<T extends { name: string; description: string }>(f: T): T {
  return {
    ...f,
    name: cleanText(f.name, "Name", 2, 60),
    description: cleanText(f.description, "Description", 1, 300),
  };
}

async function approvedLoans(ctx: QueryCtx, toolId: Id<"tools">) {
  return await ctx.db
    .query("loans")
    .withIndex("by_tool_status", (q) =>
      q.eq("toolId", toolId).eq("status", "approved"),
    )
    .collect();
}

/** On loan = approved, started and not yet returned (so overdue counts too). */
const isOut = (loans: Doc<"loans">[]) =>
  loans.some((l) => l.startDate <= today());

async function requireOwnTool(ctx: MutationCtx, toolId: Id<"tools">) {
  const user = await requireUser(ctx);
  const tool = await ctx.db.get(toolId);
  if (!tool || tool.removed) throw new ConvexError("Listing not found.");
  if (tool.ownerId !== user._id) {
    throw new ConvexError("You can only change your own listings.");
  }
  return tool;
}

/** The only unauthenticated function. Returns name and category, nothing else. */
export const listPublic = query({
  args: {},
  returns: v.array(v.object({ name: v.string(), category })),
  handler: async (ctx) => {
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_removed", (q) => q.eq("removed", false))
      .order("desc")
      .take(60);
    const out = await Promise.all(
      tools.map(async (t) => isOut(await approvedLoans(ctx, t._id))),
    );
    return tools
      .filter((_, i) => !out[i])
      .map((t) => ({ name: t.name, category: t.category }));
  },
});

export const list = query({
  args: { category: v.optional(category) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const wanted = args.category;
    const tools = await (
      wanted
        ? ctx.db
            .query("tools")
            .withIndex("by_category", (q) =>
              q.eq("removed", false).eq("category", wanted),
            )
        : ctx.db
            .query("tools")
            .withIndex("by_removed", (q) => q.eq("removed", false))
    )
      .order("desc")
      .take(200);

    return await Promise.all(
      tools.map(async (tool) => {
        const [owner, loans] = await Promise.all([
          ctx.db.get(tool.ownerId),
          approvedLoans(ctx, tool._id),
        ]);
        return {
          _id: tool._id,
          name: tool.name,
          category: tool.category,
          condition: tool.condition,
          description: tool.description,
          ownerName: owner?.name ?? "Former neighbor",
          trustedLender: owner?.trustedLender ?? false,
          isMine: tool.ownerId === user._id,
          onLoan: isOut(loans),
          // Dates only: who borrowed it is not other neighbors' business.
          booked: loans
            .map(({ startDate, endDate }) => ({ startDate, endDate }))
            .sort((a, b) => a.startDate.localeCompare(b.startDate)),
        };
      }),
    );
  },
});

export const mine = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) =>
        q.eq("ownerId", user._id).eq("removed", false),
      )
      .order("desc")
      .collect();
    return await Promise.all(
      tools.map(async (t) => {
        const [approved, waiting] = await Promise.all([
          approvedLoans(ctx, t._id),
          ctx.db
            .query("loans")
            .withIndex("by_tool_status", (q) =>
              q.eq("toolId", t._id).eq("status", "requested"),
            )
            .collect(),
        ]);
        return {
          _id: t._id,
          name: t.name,
          category: t.category,
          condition: t.condition,
          description: t.description,
          onLoan: isOut(approved),
          // Lets the UI explain why "Remove" is unavailable before it fails.
          hasApprovedLoan: approved.length > 0,
          waitingRequests: waiting.length,
        };
      }),
    );
  },
});

export const create = mutation({
  args: toolFields,
  returns: v.id("tools"),
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const existing = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) =>
        q.eq("ownerId", user._id).eq("removed", false),
      )
      .take(MAX_LISTINGS_PER_USER);
    if (existing.length >= MAX_LISTINGS_PER_USER) {
      throw new ConvexError(`You can list up to ${MAX_LISTINGS_PER_USER} tools.`);
    }
    return await ctx.db.insert("tools", {
      ...cleanFields(args),
      ownerId: user._id,
      removed: false,
    });
  },
});

export const update = mutation({
  args: { toolId: v.id("tools"), ...toolFields },
  returns: v.null(),
  handler: async (ctx, { toolId, ...fields }) => {
    await requireOwnTool(ctx, toolId);
    await ctx.db.patch(toolId, cleanFields(fields));
    return null;
  },
});

/** Owners remove their own listings; admins can remove any listing. */
export const remove = mutation({
  args: { toolId: v.id("tools") },
  returns: v.null(),
  handler: async (ctx, { toolId }) => {
    const user = await requireUser(ctx);
    if (user.role !== "admin") {
      await requireOwnTool(ctx, toolId);
      if ((await approvedLoans(ctx, toolId)).length > 0) {
        throw new ConvexError(
          "This tool has an approved loan. Mark it returned first.",
        );
      }
    }
    const tool = await ctx.db.get(toolId);
    if (!tool || tool.removed) throw new ConvexError("Listing not found.");
    await ctx.db.patch(toolId, { removed: true });

    // Nobody can answer these any more, so close them and tell the borrowers.
    // An approved loan stays open: the tool still has to come back.
    const waiting = await ctx.db
      .query("loans")
      .withIndex("by_tool_status", (q) =>
        q.eq("toolId", toolId).eq("status", "requested"),
      )
      .collect();
    for (const loan of waiting) await changeStatus(ctx, loan, "declined");
    return null;
  },
});
