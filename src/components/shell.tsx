"use client";

import { UserButton } from "@clerk/nextjs";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import {
  House,
  Inbox,
  Package,
  Search,
  Send,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { api } from "@convex/_generated/api";
import { Logo } from "./logo";
import { Skeleton, ToastProvider, useAction } from "./ui";

type NavItem = { href: string; label: string; icon: LucideIcon; count?: number };

/** Numbers that need someone's action, shown on the tabs so nothing waits unseen. */
function useAttention(enabled: boolean) {
  const incoming = useQuery(api.loans.incoming, enabled ? {} : "skip");
  const mine = useQuery(api.loans.myRequests, enabled ? {} : "skip");
  const waiting = incoming?.filter((l) => l.status === "requested").length ?? 0;
  const overdue =
    (incoming?.filter((l) => l.overdue).length ?? 0) +
    (mine?.filter((l) => l.overdue).length ?? 0);
  return { waiting, overdue, myOverdue: mine?.filter((l) => l.overdue).length ?? 0 };
}

export function DashboardShell({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useConvexAuth();
  const ensureUser = useMutation(api.users.ensure);
  const { run, message } = useAction();
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  const pathname = usePathname();
  const attention = useAttention(Boolean(me));

  useEffect(() => {
    if (isAuthenticated) void run(() => ensureUser());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per sign-in
  }, [isAuthenticated]);

  const nav: NavItem[] = [
    { href: "/dashboard", label: "Home", icon: House, count: attention.waiting + attention.overdue },
    { href: "/dashboard/browse", label: "All tools", icon: Search },
    { href: "/dashboard/listings", label: "My listings", icon: Package },
    { href: "/dashboard/requests", label: "My requests", icon: Send, count: attention.myOverdue },
    { href: "/dashboard/incoming", label: "Incoming requests", icon: Inbox, count: attention.waiting },
    ...(me?.role === "admin"
      ? [{ href: "/dashboard/admin", label: "Admin", icon: ShieldCheck }]
      : []),
  ];

  return (
    <ToastProvider>
      <header className="sticky top-0 z-30 border-b border-line bg-card/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Link href="/" aria-label="LendLoop home">
            <Logo />
          </Link>
          <UserButton />
        </div>
        <nav aria-label="Dashboard" className="mx-auto max-w-6xl overflow-x-auto px-3">
          <ul className="flex gap-1">
            {nav.map(({ href, label, icon: Icon, count }) => {
              const current = pathname === href;
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={current ? "page" : undefined}
                    className={`relative flex min-h-11 items-center gap-2 border-b-[3px] px-3 text-sm font-semibold whitespace-nowrap transition-colors ${
                      current
                        ? "border-pine text-ink"
                        : "border-transparent text-muted hover:text-ink"
                    }`}
                  >
                    <Icon aria-hidden className="size-4" />
                    {label}
                    {Boolean(count) && (
                      <span className="rounded-full bg-signal px-1.5 text-xs font-bold text-ink">
                        {count}
                        <span className="sr-only"> need your attention</span>
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </header>
      {/* Always render the page, so Next.js can check it. UserGate waits for the account. */}
      <main className="mx-auto max-w-6xl px-5 pt-8 pb-24">
        {message}
        {children}
      </main>
    </ToastProvider>
  );
}

/**
 * Pages query data that needs the user's row, which `users.ensure` creates
 * right after the first sign-in. Until it exists, show a placeholder.
 */
export function UserGate({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  return me ? children : <Skeleton />;
}

export function PageHeader({
  title,
  intro,
  action,
}: {
  title: string;
  intro?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-3xl font-bold sm:text-4xl">{title}</h1>
        {intro && <p className="mt-2 max-w-2xl text-muted">{intro}</p>}
      </div>
      {action}
    </div>
  );
}
