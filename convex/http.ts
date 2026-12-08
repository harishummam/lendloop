import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { httpAction, type ActionCtx } from "./_generated/server";
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, verify } from "./lib/signature";

const MAX_BODY_LENGTH = 4_000;

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

/** Runs the handler only if the request was signed by our n8n instance. */
const signed = (
  handler: (ctx: ActionCtx, body: Record<string, unknown>) => Promise<Response>,
) =>
  httpAction(async (ctx, request) => {
    const secret = process.env.N8N_TO_CONVEX_SECRET;
    if (!secret) {
      console.error("N8N_TO_CONVEX_SECRET is not set");
      return json({ error: "Not configured" }, 503);
    }
    const raw = await request.text();
    if (raw.length > MAX_BODY_LENGTH) return json({ error: "Too large" }, 413);

    const ok = await verify(
      secret,
      {
        method: request.method,
        path: new URL(request.url).pathname,
        body: raw,
        timestamp: request.headers.get(TIMESTAMP_HEADER) ?? "",
      },
      request.headers.get(SIGNATURE_HEADER) ?? "",
    );
    if (!ok) return json({ error: "Invalid signature" }, 401);

    let body: unknown = {};
    if (raw) {
      try {
        body = JSON.parse(raw);
      } catch {
        return json({ error: "Invalid JSON" }, 400);
      }
    }
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return json({ error: "Invalid body" }, 400);
    }
    return await handler(ctx, body as Record<string, unknown>);
  });

const text = (value: unknown): string | null =>
  typeof value === "string" && value.length > 0 && value.length <= 200
    ? value
    : null;

const http = httpRouter();

http.route({
  path: "/automation/overdue",
  method: "GET",
  handler: signed(async (ctx) =>
    json({ loans: await ctx.runQuery(internal.automation.overdue) }),
  ),
});

http.route({
  path: "/automation/claim",
  method: "POST",
  handler: signed(async (ctx, body) => {
    const claimId = text(body.claimId);
    const eventId = text(body.eventId);
    const loanId = text(body.loanId);
    const target = eventId ? { eventId } : loanId ? { loanId } : null;
    if (!claimId || !target) return json({ error: "Invalid body" }, 400);
    return json(
      await ctx.runMutation(internal.automation.claim, { claimId, target }),
    );
  }),
});

http.route({
  path: "/automation/complete",
  method: "POST",
  handler: signed(async (ctx, body) => {
    const eventId = text(body.eventId);
    const claimId = text(body.claimId);
    const { status } = body;
    if (!eventId || !claimId || (status !== "sent" && status !== "failed")) {
      return json({ error: "Invalid body" }, 400);
    }
    return json(
      await ctx.runMutation(internal.automation.complete, {
        eventId,
        claimId,
        status,
      }),
    );
  }),
});

http.route({
  path: "/automation/errors",
  method: "POST",
  handler: signed(async (ctx, body) => {
    const executionId = text(body.executionId);
    if (!executionId) return json({ error: "Invalid body" }, 400);
    await ctx.runMutation(internal.automation.reportError, {
      executionId,
      workflow: text(body.workflow) ?? "unknown",
      node: text(body.node) ?? "unknown",
    });
    return json({ recorded: true });
  }),
});

export default http;
