import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { internalMutation } from "./_generated/server";
import { addDays, today } from "./lib/dates";

/**
 * Demo data: `npx convex run seed:demo`. Runs only on an empty tool table.
 * The demo neighbors can't sign in, and example.com never receives real mail.
 */
export const demo = internalMutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    if (await ctx.db.query("tools").first()) return "Skipped: tools exist.";

    const neighbor = (name: string, trustedLender: boolean) =>
      ctx.db.insert("users", {
        tokenIdentifier: `demo|${name}`,
        name,
        email: `${name.toLowerCase()}@example.com`,
        role: "user",
        trustedLender,
      });
    const maya = await neighbor("Maya", true);
    const tom = await neighbor("Tom", false);

    const tool = (
      ownerId: Id<"users">,
      name: string,
      category: "power_tools" | "hand_tools" | "garden" | "kitchen" | "camping",
      condition: "like_new" | "good" | "worn",
      description: string,
    ) =>
      ctx.db.insert("tools", {
        ownerId, name, category, condition, description, removed: false,
      });
    await tool(maya, "Cordless drill", "power_tools", "good", "18V, two batteries and a bit set.");
    await tool(maya, "Pasta machine", "kitchen", "like_new", "Rolls and cuts. Please don't wash it, just brush it clean.");
    await tool(tom, "Four-person tent", "camping", "good", "Waterproof. Takes ten minutes to pitch.");
    await tool(tom, "Socket set", "hand_tools", "worn", "Metric, 8 to 24 mm. The 10 mm is actually here.");
    await tool(tom, "Hedge trimmer", "garden", "good", "Electric, with a 20 m extension lead.");
    const ladder = await tool(maya, "Extension ladder", "hand_tools", "good", "Reaches 6 m. Needs a roof rack or a friend.");

    // Three days overdue, so the reminder workflow has something to do.
    await ctx.db.insert("loans", {
      toolId: ladder,
      ownerId: maya,
      borrowerId: tom,
      startDate: addDays(today(), -8),
      endDate: addDays(today(), -3),
      status: "approved",
    });
    return "Demo data added.";
  },
});
