/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";
import { addDays, today } from "../convex/lib/dates";
import { sign } from "../convex/lib/signature";

const modules = import.meta.glob([
  "../convex/**/*.{ts,js}",
  "!../convex/**/*.d.ts",
  "!../convex/auth.config.ts",
]);

export const SECRET = "test-n8n-to-convex-secret";
export const day = (offset: number) => addDays(today(), offset);

export const drill = {
  name: "Cordless drill",
  category: "power_tools" as const,
  condition: "good" as const,
  description: "18V with two batteries",
};

/** Olive lends, Ben and Cara borrow, Ada is an admin. */
export async function setup() {
  const t = convexTest(schema, modules);
  const signIn = async (name: string) => {
    const as = t.withIdentity({
      name,
      email: `${name.toLowerCase()}@example.com`,
      subject: name,
      issuer: "https://clerk.test",
    });
    await as.mutation(api.users.ensure, {});
    return as;
  };
  const [olive, ben, cara, ada] = [
    await signIn("Olive"),
    await signIn("Ben"),
    await signIn("Cara"),
    await signIn("Ada"),
  ];
  await t.mutation(internal.users.setRole, {
    email: "ada@example.com",
    role: "admin",
  });
  const toolId = await olive.mutation(api.tools.create, drill);
  return { t, olive, ben, cara, ada, toolId };
}

export async function signedFetch(
  t: Awaited<ReturnType<typeof setup>>["t"],
  method: "GET" | "POST",
  path: string,
  payload?: unknown,
  override: { secret?: string; timestamp?: string; signedPath?: string } = {},
) {
  const body = payload === undefined ? "" : JSON.stringify(payload);
  const timestamp =
    override.timestamp ?? String(Math.floor(Date.now() / 1000));
  const signature = await sign(override.secret ?? SECRET, {
    method,
    path: override.signedPath ?? path,
    body,
    timestamp,
  });
  return await t.fetch(path, {
    method,
    headers: {
      "x-lendloop-timestamp": timestamp,
      "x-lendloop-signature": signature,
    },
    ...(body ? { body } : {}),
  });
}
