import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { day, drill, setup } from "./setup";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

test("the public list exposes only name and category", async () => {
  const { t } = await setup();
  expect(await t.query(api.tools.listPublic, {})).toEqual([
    { name: "Cordless drill", category: "power_tools" },
  ]);
});

test("signed-out visitors can't read or write anything else", async () => {
  const { t, toolId } = await setup();
  await expect(t.query(api.tools.list, {})).rejects.toThrow("sign in");
  await expect(t.query(api.loans.incoming, {})).rejects.toThrow("sign in");
  await expect(t.mutation(api.tools.create, drill)).rejects.toThrow("sign in");
  await expect(
    t.mutation(api.loans.request, {
      toolId,
      startDate: day(1),
      endDate: day(2),
    }),
  ).rejects.toThrow("sign in");
});

test("users can't edit or remove someone else's listing", async () => {
  const { ben, toolId } = await setup();
  await expect(
    ben.mutation(api.tools.update, { toolId, ...drill, name: "Mine now" }),
  ).rejects.toThrow("your own listings");
  await expect(ben.mutation(api.tools.remove, { toolId })).rejects.toThrow(
    "your own listings",
  );
});

test("admins can remove any listing but not edit it", async () => {
  const { t, ada, toolId } = await setup();
  await expect(
    ada.mutation(api.tools.update, { toolId, ...drill }),
  ).rejects.toThrow("your own listings");
  await ada.mutation(api.tools.remove, { toolId });
  expect(await t.query(api.tools.listPublic, {})).toEqual([]);
});

test("admin functions reject normal users", async () => {
  const { t, olive, ben } = await setup();
  const benId = await t.run(
    async (ctx) =>
      (await ctx.db.query("users").collect()).find((u) => u.name === "Ben")!._id,
  );
  await expect(olive.query(api.loans.listAll, {})).rejects.toThrow("Admins");
  await expect(olive.query(api.users.list, {})).rejects.toThrow("Admins");
  await expect(olive.query(api.automation.health, {})).rejects.toThrow("Admins");
  await expect(
    ben.mutation(api.users.setTrustedLender, { userId: benId, trusted: true }),
  ).rejects.toThrow("Admins");
});

test("signing in again doesn't reset or raise a role", async () => {
  const { ada, ben } = await setup();
  await ada.mutation(api.users.ensure, {});
  await ben.mutation(api.users.ensure, {});
  expect((await ada.query(api.users.me, {}))?.role).toBe("admin");
  expect((await ben.query(api.users.me, {}))?.role).toBe("user");
});

test("only the lender answers a request or marks it returned", async () => {
  const { olive, ben, cara, ada, toolId } = await setup();
  const loanId = await ben.mutation(api.loans.request, {
    toolId,
    startDate: day(1),
    endDate: day(2),
  });
  for (const other of [ben, cara, ada]) {
    await expect(
      other.mutation(api.loans.respond, { loanId, decision: "approved" }),
    ).rejects.toThrow("not found");
  }
  await expect(cara.mutation(api.loans.cancel, { loanId })).rejects.toThrow(
    "not found",
  );
  await olive.mutation(api.loans.respond, { loanId, decision: "approved" });
  await expect(ben.mutation(api.loans.markReturned, { loanId })).rejects.toThrow(
    "not found",
  );
  await olive.mutation(api.loans.markReturned, { loanId });
  expect((await ben.query(api.loans.myRequests, {}))[0].status).toBe("returned");
});

test("emails are shared only while a loan is approved", async () => {
  const { olive, ben, cara, toolId } = await setup();
  const loanId = await ben.mutation(api.loans.request, {
    toolId,
    startDate: day(0),
    endDate: day(2),
  });
  const benSees = async () =>
    (await ben.query(api.loans.myRequests, {}))[0].contactEmail;

  expect(await benSees()).toBeNull();
  await olive.mutation(api.loans.respond, { loanId, decision: "approved" });
  expect(await benSees()).toBe("olive@example.com");
  expect((await olive.query(api.loans.incoming, {}))[0].contactEmail).toBe(
    "ben@example.com",
  );
  expect(JSON.stringify(await cara.query(api.tools.list, {}))).not.toMatch(
    /@example\.com|Ben/,
  );
  await olive.mutation(api.loans.markReturned, { loanId });
  expect(await benSees()).toBeNull();
});
