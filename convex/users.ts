import { ConvexError, v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { getUser, requireAdmin } from "./lib/auth";
import { role } from "./lib/validators";

/**
 * Creates or refreshes the caller's own row after sign-in. It takes no
 * arguments on purpose: a client cannot choose its own name, email or role.
 */
export const ensure = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new ConvexError("Please sign in first.");
    if (!identity.email) {
      throw new ConvexError("Your account needs an email address.");
    }
    const profile = {
      name: (identity.givenName || identity.name || "Neighbor").slice(0, 60),
      email: identity.email,
    };
    const existing = await getUser(ctx);
    if (!existing) {
      await ctx.db.insert("users", {
        tokenIdentifier: identity.tokenIdentifier,
        ...profile,
        role: "user",
        trustedLender: false,
      });
    } else if (
      existing.name !== profile.name ||
      existing.email !== profile.email
    ) {
      await ctx.db.patch(existing._id, profile);
    }
    return null;
  },
});

export const me = query({
  args: {},
  handler: async (ctx) => {
    const user = await getUser(ctx);
    return user && { name: user.name, role: user.role };
  },
});

export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const users = await ctx.db.query("users").take(200);
    // Admins moderate listings and trust; they don't need email addresses.
    return users.map((u) => ({
      _id: u._id,
      name: u.name,
      role: u.role,
      trustedLender: u.trustedLender,
    }));
  },
});

export const setTrustedLender = mutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { userId, trusted }) => {
    await requireAdmin(ctx);
    if (!(await ctx.db.get(userId))) throw new ConvexError("User not found.");
    await ctx.db.patch(userId, { trustedLender: trusted });
    return null;
  },
});

/**
 * Internal: only callable with deployment access, e.g.
 *   npx convex run users:setRole '{"email":"you@example.com","role":"admin"}'
 * There is deliberately no public way to change a role.
 */
export const setRole = internalMutation({
  args: { email: v.string(), role },
  returns: v.null(),
  handler: async (ctx, args) => {
    const matches = (await ctx.db.query("users").collect()).filter(
      (u) => u.email === args.email,
    );
    if (matches.length !== 1) {
      throw new ConvexError(`Expected 1 matching user, found ${matches.length}.`);
    }
    await ctx.db.patch(matches[0]._id, { role: args.role });
    return null;
  },
});
