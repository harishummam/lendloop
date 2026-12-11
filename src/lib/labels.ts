export const CATEGORIES = {
  power_tools: "Power tools",
  hand_tools: "Hand tools",
  garden: "Garden",
  kitchen: "Kitchen",
  camping: "Camping",
  other: "Other",
} as const;
export type Category = keyof typeof CATEGORIES;

/** A soft tint per category, so a long list can be scanned by color as well as text. */
export const CATEGORY_TINT: Record<Category, string> = {
  power_tools: "bg-[#fde8c4] text-[#7a4a00]",
  hand_tools: "bg-[#e9e2d3] text-[#5c4a2a]",
  garden: "bg-[#d9ecd6] text-[#2f5a2a]",
  kitchen: "bg-[#f6dde3] text-[#7d2f45]",
  camping: "bg-[#dbe6f2] text-[#2b4f75]",
  other: "bg-[#e6e9ec] text-[#47525e]",
};

export const CONDITIONS = {
  like_new: "Like new",
  good: "Good",
  worn: "Worn but works",
} as const;
export type Condition = keyof typeof CONDITIONS;

export const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? "" : "s"}`;

/** Formats a "YYYY-MM-DD" calendar date without shifting it across timezones. */
export const formatDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

/** "Thu 10 Dec": the weekday helps people plan a handover. */
export const formatDay = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

export const formatRange = (r: { startDate: string; endDate: string }) =>
  r.startDate === r.endDate
    ? formatDate(r.startDate)
    : `${formatDate(r.startDate)} – ${formatDate(r.endDate)}`;

/** Today as "YYYY-MM-DD" in the visitor's own timezone. */
export const localDate = () => {
  const d = new Date();
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
};

export const timeAgo = (ms: number) => {
  const minutes = Math.round((Date.now() - ms) / 60_000);
  if (minutes < 1) return "just now";
  const format = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (minutes < 60) return format.format(-minutes, "minute");
  if (minutes < 60 * 24) return format.format(-Math.round(minutes / 60), "hour");
  return format.format(-Math.round(minutes / 1440), "day");
};
