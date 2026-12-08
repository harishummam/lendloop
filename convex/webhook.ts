import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, sign } from "./lib/signature";

const RETRY_DELAYS_MS = [5_000, 30_000, 120_000, 600_000];

/**
 * Hands one notification to n8n. The payload is only an event id: n8n gets
 * the recipient and message fields when it claims the event.
 */
export const deliver = internalAction({
  args: { eventId: v.id("automationEvents"), attempt: v.number() },
  returns: v.null(),
  handler: async (ctx, { eventId, attempt }) => {
    let problem: string;
    try {
      const url = process.env.N8N_WEBHOOK_URL;
      const secret = process.env.CONVEX_TO_N8N_SECRET;
      if (!url || !secret) throw new Error("n8n is not configured");

      const body = JSON.stringify({ eventId });
      const timestamp = String(Math.floor(Date.now() / 1000));
      const signature = await sign(secret, {
        method: "POST",
        path: new URL(url).pathname,
        body,
        timestamp,
      });
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          [TIMESTAMP_HEADER]: timestamp,
          [SIGNATURE_HEADER]: signature,
        },
        body,
        signal: AbortSignal.timeout(10_000),
      });
      if (response.ok) return null;
      problem = `n8n answered ${response.status}`;
    } catch (error) {
      problem = error instanceof Error ? error.message : "unknown error";
    }

    console.error(`Webhook ${eventId} attempt ${attempt} failed: ${problem}`);
    const delay = RETRY_DELAYS_MS[attempt - 1];
    if (delay === undefined) {
      await ctx.runMutation(internal.automation.giveUp, { eventId });
    } else {
      await ctx.scheduler.runAfter(delay, internal.webhook.deliver, {
        eventId,
        attempt: attempt + 1,
      });
    }
    return null;
  },
});
