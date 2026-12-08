import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval(
  "flag stalled automation events",
  { minutes: 10 },
  internal.automation.flagStalled,
);

export default crons;
