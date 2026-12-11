import { SignInButton } from "@clerk/nextjs";
import { BellRing, CalendarCheck, PackagePlus } from "lucide-react";
import Link from "next/link";
import { AuthSwitch } from "@/components/auth-switch";
import { Logo } from "@/components/logo";
import { PublicTools } from "@/components/public-tools";

const STEPS = [
  {
    icon: PackagePlus,
    title: "List what you don't use every day",
    body: "A name, a category and a line about it. Neighbors see your first name, never your email.",
  },
  {
    icon: CalendarCheck,
    title: "Request it for the days you need",
    body: "The owner gets an email and approves or declines. Once approved, you swap emails to arrange the handover.",
  },
  {
    icon: BellRing,
    title: "Bring it back",
    body: "The lender marks it returned. If it's late, LendLoop sends a friendly daily reminder so nobody has to chase.",
  },
];

export default function Home() {
  return (
    <>
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Logo />
        <AuthSwitch
          signedOut={
            <SignInButton mode="modal" forceRedirectUrl="/dashboard">
              <button className="btn">Sign in</button>
            </SignInButton>
          }
          signedIn={
            <Link href="/dashboard" className="btn">
              Dashboard
            </Link>
          }
        />
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-20">
        <section className="relative overflow-hidden rounded-2xl bg-pine px-6 py-12 text-white sm:px-12 sm:py-16">
          <div className="relative z-10 max-w-2xl">
            <p className="text-sm font-bold tracking-widest text-signal uppercase">Your neighborhood tool library</p>
            <h1 className="mt-4 font-display text-4xl leading-[1.05] font-bold text-balance sm:text-6xl">
              Borrow what you need. Lend what you don&rsquo;t.
            </h1>
            <p className="mt-5 max-w-lg text-lg text-white/85">
              The drill you need for one afternoon is probably in a garage down the street.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <AuthSwitch
                signedOut={
                  <SignInButton mode="modal" forceRedirectUrl="/dashboard">
                    <button className="btn btn-signal min-h-12 px-6 text-base">Sign in to lend or borrow</button>
                  </SignInButton>
                }
                signedIn={
                  <Link href="/dashboard" className="btn btn-signal min-h-12 px-6 text-base">
                    Open your dashboard
                  </Link>
                }
              />
              <a href="#board" className="font-semibold text-white/85 underline underline-offset-4 hover:text-white">
                See what&rsquo;s on the board
              </a>
            </div>
          </div>
          <LoanCardArt />
        </section>

        <section aria-labelledby="how" className="mt-14">
          <h2 id="how" className="font-display text-2xl font-bold">
            How it works
          </h2>
          <ol className="mt-5 grid gap-4 md:grid-cols-3">
            {STEPS.map(({ icon: Icon, title, body }, i) => (
              <li key={title} className="card">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-full bg-pine-soft text-pine">
                    <Icon aria-hidden className="size-5" />
                  </span>
                  <span className="text-sm font-bold text-muted">Step {i + 1}</span>
                </div>
                <h3 className="mt-3 font-display text-lg font-semibold">{title}</h3>
                <p className="mt-1 text-muted">{body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="board" aria-labelledby="board-title" className="mt-14 scroll-mt-6">
          <h2 id="board-title" className="font-display text-2xl font-bold">
            On the board today
          </h2>
          <p className="mt-1 text-muted">Available right now. Sign in to see details and pick dates.</p>
          <PublicTools />
        </section>
      </main>
    </>
  );
}

/** A library loan card: the metaphor the whole app is built on. Decorative only. */
function LoanCardArt() {
  return (
    <div
      aria-hidden
      className="absolute top-10 -right-6 hidden w-64 rotate-6 rounded-xl bg-card p-5 text-ink shadow-2xl lg:block xl:right-12"
    >
      <div className="mx-auto mb-4 size-3 rounded-full bg-pine" />
      <p className="font-display text-xl font-bold">Loan card</p>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-muted">Item</dt>
        <dd className="font-semibold">Cordless drill</dd>
        <dt className="text-muted">Lent by</dt>
        <dd className="font-semibold">Maya</dd>
        <dt className="text-muted">Due back</dt>
        <dd className="font-semibold">Saturday</dd>
      </dl>
      <p className="mt-4 -rotate-6 border-2 border-stamp py-1 text-center font-display font-bold tracking-widest text-stamp">
        RETURNED
      </p>
    </div>
  );
}
