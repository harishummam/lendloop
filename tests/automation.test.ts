import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import { verify } from "../convex/lib/signature";
import { SECRET, day, setup, signedFetch } from "./setup";

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("N8N_TO_CONVEX_SECRET", SECRET);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

type World = Awaited<ReturnType<typeof setup>>;

async function overdueLoan({ t, toolId }: World) {
  return await t.run(async (ctx) => {
    const tool = (await ctx.db.get(toolId))!;
    const ben = (await ctx.db.query("users").collect()).find(
      (u) => u.name === "Ben",
    )!;
    return await ctx.db.insert("loans", {
      toolId,
      ownerId: tool.ownerId,
      borrowerId: ben._id,
      startDate: day(-5),
      endDate: day(-2),
      status: "approved",
    });
  });
}

const post = async (w: World, path: string, body: unknown) =>
  await (await signedFetch(w.t, "POST", `/automation/${path}`, body)).json();
const overdue = async (w: World) =>
  (await (await signedFetch(w.t, "GET", "/automation/overdue")).json()).loans;

test("rejects unsigned, forged, stale and redirected requests", async () => {
  const { t } = await setup();
  const path = "/automation/overdue";
  const statuses = [
    (await t.fetch(path, { method: "GET" })).status,
    (await signedFetch(t, "GET", path, undefined, { secret: "wrong" })).status,
    (
      await signedFetch(t, "GET", path, undefined, {
        timestamp: String(Math.floor(Date.now() / 1000) - 600),
      })
    ).status,
    (
      await signedFetch(t, "GET", path, undefined, {
        signedPath: "/automation/claim",
      })
    ).status,
  ];
  expect(statuses).toEqual([401, 401, 401, 401]);
  expect((await signedFetch(t, "GET", path)).status).toBe(200);
});

test("the overdue list carries no personal data", async () => {
  const w = await setup();
  const loanId = await overdueLoan(w);
  expect(await overdue(w)).toEqual([{ loanId }]);
});

test("a reminder is claimed once, and retries don't duplicate it", async () => {
  const w = await setup();
  const loanId = await overdueLoan(w);

  const first = await post(w, "claim", { loanId, claimId: "run-1" });
  expect(first).toMatchObject({
    claimed: true,
    email: "ben@example.com",
    daysOverdue: 2,
  });
  // Same execution retrying after a lost response.
  expect(await post(w, "claim", { loanId, claimId: "run-1" })).toEqual(first);
  // A second execution gets nothing, not even the email address.
  expect(await post(w, "claim", { loanId, claimId: "run-2" })).toEqual({
    claimed: false,
  });

  const done = { eventId: first.eventId, claimId: "run-1", status: "sent" };
  expect(await post(w, "complete", done)).toEqual({ recorded: true });
  expect(await post(w, "complete", done)).toEqual({ recorded: true });
  expect(await post(w, "complete", { ...done, status: "failed" })).toEqual({
    recorded: false,
  });
  expect(await overdue(w)).toEqual([]);
  const events = await w.t.run((ctx) =>
    ctx.db.query("automationEvents").collect(),
  );
  expect(events.map((e) => e.status)).toEqual(["sent"]);

  // A new day means one new reminder.
  vi.setSystemTime(Date.now() + 24 * 60 * 60 * 1000);
  expect(await overdue(w)).toEqual([{ loanId }]);
});

test("a failed send can be retried; a crashed run is not", async () => {
  const w = await setup();
  const loanId = await overdueLoan(w);
  const { eventId } = await post(w, "claim", { loanId, claimId: "run-1" });
  await post(w, "complete", { eventId, claimId: "run-1", status: "failed" });
  expect(await overdue(w)).toEqual([{ loanId }]);

  expect((await post(w, "claim", { loanId, claimId: "run-2" })).claimed).toBe(
    true,
  );
  const crash = { executionId: "run-2", workflow: "Overdue", node: "Send" };
  await post(w, "errors", crash);
  await post(w, "errors", crash);
  expect(await overdue(w)).toEqual([]);
  const health = await w.ada.query(api.automation.health, {});
  expect(health.problems.map((p) => p.status)).toEqual(["stalled"]);
  expect(health.errors).toHaveLength(1);
});

test("no reminder once the tool is back", async () => {
  const w = await setup();
  const loanId = await overdueLoan(w);
  await w.olive.mutation(api.loans.markReturned, { loanId });
  expect(await post(w, "claim", { loanId, claimId: "run-1" })).toEqual({
    claimed: false,
  });
});

test("the outgoing webhook is signed and carries only an event id", async () => {
  vi.stubEnv("N8N_WEBHOOK_URL", "http://n8n.test/webhook/loan-event");
  vi.stubEnv("CONVEX_TO_N8N_SECRET", "outgoing");
  const fetchMock = vi.fn(async () => new Response("{}"));
  vi.stubGlobal("fetch", fetchMock);

  const w = await setup();
  await w.ben.mutation(api.loans.request, {
    toolId: w.toolId,
    startDate: day(1),
    endDate: day(2),
  });
  await w.t.finishAllScheduledFunctions(vi.runAllTimers);

  expect(fetchMock).toHaveBeenCalledTimes(1);
  const init = (fetchMock.mock.calls as unknown as [string, RequestInit][])[0][1];
  const headers = init.headers as Record<string, string>;
  expect(Object.keys(JSON.parse(init.body as string))).toEqual(["eventId"]);
  expect(
    await verify(
      "outgoing",
      {
        method: "POST",
        path: "/webhook/loan-event",
        body: init.body as string,
        timestamp: headers["x-lendloop-timestamp"],
      },
      headers["x-lendloop-signature"],
    ),
  ).toBe(true);
});

test("if n8n stays down, the event is marked failed and an admin can retry", async () => {
  vi.stubEnv("N8N_WEBHOOK_URL", "http://n8n.test/webhook/loan-event");
  vi.stubEnv("CONVEX_TO_N8N_SECRET", "outgoing");
  vi.spyOn(console, "error").mockImplementation(() => {});
  const fetchMock = vi.fn(async () => new Response("", { status: 503 }));
  vi.stubGlobal("fetch", fetchMock);

  const w = await setup();
  await w.ben.mutation(api.loans.request, {
    toolId: w.toolId,
    startDate: day(1),
    endDate: day(2),
  });
  await w.t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(fetchMock).toHaveBeenCalledTimes(5);

  const { problems } = await w.ada.query(api.automation.health, {});
  expect(problems.map((p) => p.status)).toEqual(["failed"]);
  fetchMock.mockImplementation(async () => new Response("{}"));
  await w.ada.mutation(api.automation.retry, { eventId: problems[0]._id });
  await w.t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(fetchMock).toHaveBeenCalledTimes(6);
});

test("events n8n accepted but never finished get flagged", async () => {
  const w = await setup();
  const loanId = await overdueLoan(w);
  await post(w, "claim", { loanId, claimId: "run-1" });
  vi.setSystemTime(Date.now() + 21 * 60 * 1000);
  await w.t.mutation(internal.automation.flagStalled, {});
  const { problems } = await w.ada.query(api.automation.health, {});
  expect(problems.map((p) => p.status)).toEqual(["stalled"]);
});
