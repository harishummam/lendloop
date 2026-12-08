"use client";

import { UserButton } from "@clerk/nextjs";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@convex/_generated/api";
import { Admin } from "./admin";
import { Browse } from "./browse";
import { Incoming, MyRequests } from "./loans";
import { MyListings } from "./my-listings";
import { Loading, useAction } from "./ui";

const TABS = {
  browse: { label: "All tools", view: Browse },
  listings: { label: "My listings", view: MyListings },
  requests: { label: "My requests", view: MyRequests },
  incoming: { label: "Incoming requests", view: Incoming },
  admin: { label: "Admin", view: Admin },
};
type Tab = keyof typeof TABS;

export function Dashboard() {
  const { isAuthenticated } = useConvexAuth();
  const ensureUser = useMutation(api.users.ensure);
  const { run, message } = useAction();
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  const [tab, setTab] = useState<Tab>("browse");

  useEffect(() => {
    if (isAuthenticated) void run(() => ensureUser());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per sign-in
  }, [isAuthenticated]);

  const View = TABS[tab].view;
  const tabs = (Object.keys(TABS) as Tab[]).filter(
    (key) => key !== "admin" || me?.role === "admin",
  );

  return (
    <div className="mx-auto max-w-5xl px-5 pb-20">
      <header className="flex items-center justify-between py-6">
        <Link href="/" className="font-display text-xl font-bold">
          LendLoop
        </Link>
        <UserButton />
      </header>
      {!me ? (
        (message ?? <Loading />)
      ) : (
        <>
          <nav aria-label="Dashboard" className="flex flex-wrap gap-2">
            {tabs.map((key) => (
              <button
                key={key}
                aria-current={key === tab ? "page" : undefined}
                onClick={() => setTab(key)}
                className={`btn ${key === tab ? "btn-primary" : ""}`}
              >
                {TABS[key].label}
              </button>
            ))}
          </nav>
          <main className="mt-8">
            <h1 className="font-display text-3xl font-bold">{TABS[tab].label}</h1>
            <View />
          </main>
        </>
      )}
    </div>
  );
}
