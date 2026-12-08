import { SignInButton } from "@clerk/nextjs";
import Link from "next/link";
import { AuthSwitch } from "@/components/auth-switch";
import { PublicTools } from "@/components/public-tools";

export default function Home() {
  return (
    <main className="mx-auto max-w-5xl px-5 pb-20">
      <header className="py-6 font-display text-xl font-bold">LendLoop</header>

      <section className="rounded-xl bg-pine px-6 py-12 text-white sm:px-12 sm:py-16">
        <h1 className="font-display text-4xl font-bold leading-tight text-balance sm:text-6xl">
          <span className="sm:block">Borrow what you need.</span>{" "}
          <span className="sm:block">Lend what you don&rsquo;t.</span>
        </h1>
        <p className="mt-5 max-w-lg text-lg text-white/85">
          The drill you need for one afternoon is probably in a garage down the
          street.
        </p>
        <div className="mt-8">
          <AuthSwitch
            signedOut={
              <SignInButton mode="modal" forceRedirectUrl="/dashboard">
                <button className="btn min-h-12 border-signal bg-signal px-6 text-base text-ink hover:bg-white">
                  Sign in to lend or borrow
                </button>
              </SignInButton>
            }
            signedIn={
              <Link
                href="/dashboard"
                className="btn min-h-12 border-signal bg-signal px-6 text-base text-ink hover:bg-white"
              >
                Open your dashboard
              </Link>
            }
          />
        </div>
      </section>

      <section className="mt-12">
        <h2 className="font-display text-2xl font-bold">On the board today</h2>
        <PublicTools />
      </section>
    </main>
  );
}
