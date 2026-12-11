import { addDays, daysBetween } from "@convex/lib/dates";
import { formatDate, localDate, plural } from "./labels";

type Range = { startDate: string; endDate: string };

/** An overdue tool is still out, so its booking runs at least until today. */
const effectiveEnd = (r: Range) => (r.endDate < localDate() ? localDate() : r.endDate);

/** The booking that clashes with these dates, if any. Convex re-checks for real. */
export const findClash = (booked: Range[], range: Range) =>
  booked.find(
    (b) => range.startDate <= effectiveEnd(b) && b.startDate <= range.endDate,
  );

/** First day from today with no booking on it. */
export function nextFreeDay(booked: Range[]) {
  let day = localDate();
  let clash;
  while ((clash = findClash(booked, { startDate: day, endDate: day }))) {
    day = addDays(effectiveEnd(clash), 1);
  }
  return day;
}

/** Suggests the first free three days, so the form never opens on taken dates. */
export function suggestDates(booked: Range[]) {
  let start = localDate();
  let clash;
  while ((clash = findClash(booked, { startDate: start, endDate: addDays(start, 2) }))) {
    start = addDays(effectiveEnd(clash), 1);
  }
  return { startDate: start, endDate: addDays(start, 2) };
}

export const loanLength = (r: Range) => daysBetween(r.startDate, r.endDate) + 1;

export type Tone = "neutral" | "good" | "wait" | "bad";

/** The one thing to know about an approved loan's timing, in plain words. */
export function dueInfo(loan: Range & { status: string }): { text: string; tone: Tone } | null {
  if (loan.status !== "approved") return null;
  const today = localDate();
  if (loan.endDate < today) {
    return { text: `Overdue by ${plural(daysBetween(loan.endDate, today), "day")}`, tone: "bad" };
  }
  if (loan.startDate > today) {
    return { text: `Starts ${formatDate(loan.startDate)}`, tone: "neutral" };
  }
  if (loan.endDate === today) return { text: "Due back today", tone: "wait" };
  return {
    text: `Due back in ${plural(daysBetween(today, loan.endDate), "day")}`,
    tone: "good",
  };
}
