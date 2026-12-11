# LendLoop

**Borrow what you need. Lend what you don't.** A neighborhood tool-lending board built with Next.js (App Router), Clerk, Convex, n8n and TypeScript.

Neighbors list tools, request them for a date range, and approve, decline or close loans. n8n emails people when a request changes and reminds borrowers when a tool is overdue.

## Run it locally

You need Node 22.12+ (or 24+), Docker, and a free Clerk app. Convex runs locally, so it needs no account.

1. **Install and configure Clerk**

   ```bash
   npm install
   cp .env.example .env.local   # add your two Clerk keys
   ```

   In the Clerk dashboard, create a JWT template named `convex` with these claims:

   ```json
   {
     "aud": "convex",
     "name": "{{user.full_name}}",
     "given_name": "{{user.first_name}}",
     "email": "{{user.primary_email_address}}"
   }
   ```

2. **Start Convex.** Choose a local deployment. The first run stops and asks for the Clerk issuer, which is shown on the JWT template page.

   ```bash
   npx convex dev --once
   npx convex env set CLERK_JWT_ISSUER_DOMAIN https://your-app.clerk.accounts.dev
   npx convex dev               # keep this running
   ```

3. **Start n8n, the test inbox and the app** in a second terminal

   ```bash
   npm run setup:automation     # n8n + Mailpit in Docker, secrets, workflows
   npx convex run seed:demo     # optional sample data, including an overdue loan
   npm run dev
   ```

| What | Where |
|---|---|
| App | http://localhost:3000 |
| Emails sent by n8n | http://localhost:8025 |
| n8n editor (create a local owner account on first visit) | http://localhost:5678 |

**Become an admin** after signing in once:

```bash
npx convex run users:setRole '{"email":"you@example.com","role":"admin"}'
```

**Send overdue reminders now:** open "LendLoop: Overdue reminders" in n8n and run it from the "Run now" trigger. Run it twice: the second run sends nothing.

**Checks:** `npm test`, `npm run typecheck`, `npm run lint`

### Environment variables

| Variable | Stored in | Purpose |
|---|---|---|
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | `.env.local` | Clerk |
| `NEXT_PUBLIC_CONVEX_URL` | `.env.local` (automatic) | Browser to Convex |
| `CLERK_JWT_ISSUER_DOMAIN` | Convex | Whose sign-in tokens Convex trusts |
| `CONVEX_TO_N8N_SECRET` | Convex and an n8n credential | Signs webhooks to n8n |
| `N8N_TO_CONVEX_SECRET` | Convex and an n8n credential | Signs n8n's calls to Convex |
| `N8N_WEBHOOK_URL` | Convex | Where Convex sends events |
| `CONVEX_SITE_URL` | `.env.n8n` | How n8n reaches Convex |
| `N8N_ENCRYPTION_KEY` | `.env.n8n` | Encrypts n8n's stored credentials |

`setup:automation` creates the n8n values at random in `.env.n8n`, which is git-ignored.

**Using Convex Cloud instead?** It can't reach n8n on your localhost. Expose port 5678 through a tunnel, set `N8N_WEBHOOK_URL` and `CONVEX_SITE_URL` in `.env.n8n`, and run `npm run setup:automation` again.

## Design decisions

Most visits start with an email ("Sam wants your drill"), so the UI is built around one question: what do I need to do now?

- **Home shows what needs you first.** Requests to answer and late tools come before everything else, each with its action on the card. When nothing needs you, it says so.
- **One page per job, with real URLs.** Browse, My listings, My requests and Incoming are separate routes, so the back button, bookmarks and email links all work. Tab badges count only things that need action.
- **Availability is a date, not a yes or no.** Cards say "Available now" or "Free from Sat 12 Dec". A tool that hasn't come back says "Not returned yet" instead of guessing a date.
- **You can't pick dates that will fail.** The request form opens on the first free dates and checks clashes, reversed dates and the 30-day limit as you type. Convex still checks again on the server.
- **Every loan shows where it stands.** A small Requested → Approved → Returned tracker, plus one badge for timing ("Due back in 2 days", "Overdue by 2 days"). If a request's dates pass before anyone answers, it says so and offers the only useful action.
- **Buttons say what they will do.** "Approving declines other requests for the same dates." Removing a listing or marking a loan returned asks first. A listing with an active loan explains why it can't be removed instead of showing a button that fails.
- **Colour means the same thing everywhere.** Green is fine, yellow needs you, red is a problem. Text always says it too, so colour is never the only signal.
- **Privacy is visible.** The "Email Sam" button notes that emails are shared only while a loan is active.
- **Feedback for every action.** Results show as toasts announced to screen readers. Errors appear next to the button that caused them.
- **Accessible and mobile-first.** Buttons are at least 40 px tall, focus is always visible, dialogs use the native `<dialog>` element, and every page was checked at 390 px wide. Form fields use 16 px text on phones so iOS doesn't zoom.
- **Search is instant.** Browse loads the board once and filters on the device, so typing and filter chips respond without a round trip.

## Architecture

```mermaid
sequenceDiagram
    participant B as Browser (Next.js + Clerk)
    participant C as Convex
    participant N as n8n
    participant M as Email
    B->>C: Request, approve, return...
    Note over C: One transaction saves the loan<br/>and queues a message
    C->>N: Signed webhook { eventId }
    N->>C: Signed claim
    C-->>N: Recipient and message fields
    N->>M: Send
    N->>C: Signed write-back: sent or failed
    C-->>B: Live activity on the loan
```

The overdue workflow runs daily at 09:00 UTC and uses the same claim, send, write-back steps for each loan. A 12:00 run catches anything the first one missed; it sends nothing if all went well.

| Path | Contents |
|---|---|
| `convex/tools.ts`, `loans.ts`, `users.ts` | Business rules and access control |
| `convex/automation.ts`, `http.ts`, `webhook.ts` | Both sides of the n8n integration |
| `convex/lib/signature.ts` | HMAC signing and verification |
| `n8n/workflows/` | Exported workflows |
| `tests/` | Permission, loan and automation tests |

## Security decisions

- **Access control lives in Convex.** Every function checks the caller itself. The Next.js proxy only redirects signed-out visitors.
- **Roles can't be changed from the app.** They are stored in Convex and changed by an internal function that needs deployment access. Name and email come from the verified Clerk token, never from arguments.
- **Admins get only what they need.** They can remove listings, view loans, mark Trusted Lenders and resend failed messages. They can't edit listings or answer requests for other people.
- **Only the lender can mark a loan returned**, because they are the one who gets the tool back.
- **No double bookings.** Approval re-checks the dates inside a serializable Convex transaction.
- **Both directions are signed** with HMAC-SHA256 and separate secrets. The signature covers the timestamp, method, path and raw body, and expires after 5 minutes.
- **Limits:** 20 borrow requests per person per day (each one sends an email), 50 listings per person, 30 days per loan.

## Data minimization

- The public list returns a tool's name and category. No ids, no owners.
- Neighbors see each other's first name. Lender and borrower see each other's email only while a loan is approved.
- Webhooks and the overdue list contain only ids. n8n gets one recipient's details after it claims that message.
- n8n doesn't save successful runs. Failed runs are deleted after 3 days.
- Error reports contain the workflow, node and run id, not message content.

## Reliability

| What goes wrong | What happens |
|---|---|
| n8n is down | Convex retries 4 times over about 13 minutes, then shows "Not sent" to admins |
| Convex retries a webhook n8n already handled | The second run can't claim the message, so it stops |
| A write-back is repeated | Same result, no new record |
| The email server is down | 3 tries, then "Not sent". Admins can resend notifications; reminders go out on the next run |
| An n8n run crashes | The error workflow reports it, and the message is marked "May have been sent" |

**The trade-off:** when it's unclear whether an email went out, LendLoop doesn't resend it automatically. I preferred a rare missing email, visible to admins, over sending duplicates. One gap remains: if the mail server accepts a message but the connection drops before it confirms, n8n's own retry can send it twice. A mail provider with idempotency keys would close that.

## What I would change for production

- **n8n:** run it on Postgres behind HTTPS, expose only the webhook path, and use external task runners.
- **Email:** use a transactional provider with idempotency keys, bounce handling and unsubscribe settings.
- **Secrets:** keep them in a secrets manager and support two valid keys at once, so they can be rotated without downtime.
- **Monitoring:** send failed messages and stalled runs to Sentry or Datadog, with an alert if the daily run doesn't happen.
- **Audit:** log admin actions such as removals and trust changes.
- **Privacy:** sync Clerk account deletions, and set a retention period for old loans.
- **Scale:** paginate the lists, which are currently capped.
- **Time zones:** due dates use UTC. A real neighborhood should have its own time zone.
