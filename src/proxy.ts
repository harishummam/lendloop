import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isDashboard = createRouteMatcher(["/dashboard(.*)"]);

// Convenience only: it sends signed-out visitors to sign-in. The real access
// control is in the Convex functions, which check every call themselves.
export default clerkMiddleware(async (auth, request) => {
  if (isDashboard(request)) await auth.protect();
});

export const config = {
  matcher: ["/((?!_next|.*\\.(?:ico|png|svg|css|js|woff2?)$).*)"],
};
