import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { day, setup } from "./setup";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

test.each([
  ["a past start", day(-3), day(1), "in the past"],
  ["an end before the start", day(5), day(4), "before the start"],
  ["more than 30 days", day(1), day(31), "at most 30 days"],
  ["an impossible date", "2027-02-31", "2027-03-01", "valid dates"],
  ["a bad format", "tomorrow", "later", "valid dates"],
  ["a date too far ahead", day(200), day(201), "days ahead"],
])("rejects %s", async (_, startDate, endDate, message) => {
  const { ben, toolId } = await setup();
  await expect(
    ben.mutation(api.loans.request, { toolId, startDate, endDate }),
  ).rejects.toThrow(message);
});

test("you can't borrow your own tool", async () => {
  const { olive, toolId } = await setup();
  await expect(
    olive.mutation(api.loans.request, {
      toolId,
      startDate: day(1),
      endDate: day(2),
    }),
  ).rejects.toThrow("your own tool");
});

test("approving a request declines overlapping ones and blocks the dates", async () => {
  const { olive, ben, cara, toolId } = await setup();
  const loanId = await ben.mutation(api.loans.request, {
    toolId,
    startDate: day(1),
    endDate: day(5),
  });
  await cara.mutation(api.loans.request, {
    toolId,
    startDate: day(5),
    endDate: day(7),
  });
  await olive.mutation(api.loans.respond, { loanId, decision: "approved" });
  expect((await cara.query(api.loans.myRequests, {}))[0].status).toBe(
    "declined",
  );
  await expect(
    cara.mutation(api.loans.request, {
      toolId,
      startDate: day(4),
      endDate: day(8),
    }),
  ).rejects.toThrow("already booked");
  // The day after the loan ends is free.
  await cara.mutation(api.loans.request, {
    toolId,
    startDate: day(6),
    endDate: day(8),
  });
});

test("a loan can't be answered twice", async () => {
  const { olive, ben, toolId } = await setup();
  const loanId = await ben.mutation(api.loans.request, {
    toolId,
    startDate: day(1),
    endDate: day(2),
  });
  await olive.mutation(api.loans.respond, { loanId, decision: "declined" });
  await expect(
    olive.mutation(api.loans.respond, { loanId, decision: "approved" }),
  ).rejects.toThrow("already declined");
});

test("an owner can't remove a tool that is booked", async () => {
  const { olive, ben, toolId } = await setup();
  const loanId = await ben.mutation(api.loans.request, {
    toolId,
    startDate: day(0),
    endDate: day(2),
  });
  await olive.mutation(api.loans.respond, { loanId, decision: "approved" });
  await expect(olive.mutation(api.tools.remove, { toolId })).rejects.toThrow(
    "approved loan",
  );
});

test("requests per day are capped", async () => {
  const { ben, toolId } = await setup();
  const dates = { toolId, startDate: day(1), endDate: day(2) };
  for (let i = 0; i < 20; i++) {
    const loanId = await ben.mutation(api.loans.request, dates);
    await ben.mutation(api.loans.cancel, { loanId });
  }
  await expect(ben.mutation(api.loans.request, dates)).rejects.toThrow(
    "Too many requests",
  );
});
