# VerifyChain Africa

Product authentication for packaged goods made and sold in Nigeria: drinks, food, cosmetics, pharmaceutical, household and agro-processed products.

Every unit gets a unique, signed QR code. Shoppers scan it with their phone camera and get an answer in the browser in seconds: genuine, already checked, or possibly refilled or repacked. Brands and regulators get a dashboard of scans and fraud alerts.

## How verification works

**Two-code protection** (`AuthMode.PAIRED`) is for products that are opened. Each unit has two QR codes:

1. **Outer code.** On the outside of the pack. The shopper scans it and taps *Verify*. The unit is confirmed and remembered on that phone for 10 minutes.
2. **Hidden code.** Printed where it can only be seen after opening: inside a cap, lid or box flap, or under a seal. Each product stores its packaging and a "where is the hidden code" hint, and the scan page uses them in its instructions. The shopper scans it and taps *Confirm*. The hidden code is checked against the unit scanned in step 1:
   - **Matches and not used before:** genuine, first check confirmed.
   - **Used before:** warning, and the hidden code is flagged (unless the same shopper is re-checking within 24 hours).
   - **Belongs to a different unit:** the shopper is asked to scan the unit they opened. A repeat mismatch from the same phone flags the hidden code.

**Single-code protection** (`AuthMode.SINGLE`) is for sachets, cans, pouches, bags and wrappers. One QR code per unit that can be verified as genuine once. Printing it under a scratch-off panel or across the seal makes it harder to copy.

Products checked more than once by different people (clothing, footwear, electronics) are not served yet. They need a re-checkable mode.

In the database and the API, `Bottle` means a unit and its outer code, and `Cap` means its hidden code. The names are historical and are not shown to brands or shoppers. Shopper wording lives in `lib/verify-copy.ts`.

Nothing is recorded until the consumer taps the button. Link previews, crawlers and browser prefetching can't mark a product as opened. The first-open check is atomic, so two simultaneous scans can't both be told a product is genuine.

QR links are HMAC-signed, and tampered or made-up codes are rejected.

## Fraud detection

A rule-based pipeline runs daily (Vercel Cron) and raises alerts for:

| Rule | Signal |
| --- | --- |
| Repeat scan abuse | The same unit scanned many times in 24 hours |
| Geographic teleportation | The same unit scanned in two places too far apart for the time between scans |
| Supply chain drift | A unit scanned more than 300 km from the batch's target region |
| Bot activity | Many scans from one source within 2 minutes (grouped by a keyed hash of the IP; raw IPs are never stored) |

Location is optional. The consumer's phone asks for permission when they tap *Verify*, and verification still works if they decline.

## Platform

- **Manufacturer portal:** sign-up with Google or email, a three-step application, a pilot batch of up to 100 units before going live, products (editable, can be made inactive), batches with manufacture date, expiry and lot number, QR export as a streamed ZIP (PNG or SVG, optional printed code and caption, print guide), a company profile, scan logs, fraud alerts, billing plans.
- **Email:** application, status, allowance and payment emails, email confirmation and password reset links, through Resend. Optional: without `RESEND_API_KEY` nothing is sent and everything else works.
- **Contact form:** `/contact` stores "Talk to us" messages, listed in the admin portal under Contact requests.
- **Admin portal:** a manufacturer onboarding pipeline (review → compliance → integration → pilot → production), a fraud map, alerts, users and roles, and regulatory exports.
- **Factory integration:** production-line scanners link hidden codes to outer codes through an HMAC-authenticated API with per-company factory keys (`POST /api/factory/pairing`).
- **Roles:** super admin, manufacturer admin, factory operator, fraud analyst, regulatory observer (read-only, scoped), distributor manager, support. Access is enforced in `proxy.ts`.

## Stack

Next.js 16 (App Router, Server Actions), React 19, TypeScript, Tailwind CSS v4, Prisma with PostgreSQL, next-auth v5 (Google and email/password), Upstash Redis rate limiting, Leaflet maps, and Vercel hosting and cron.

## Running locally

```bash
npm install
npx prisma migrate dev
npm run dev
```

Environment variables (`.env.local`):

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL`, `DIRECT_URL` | PostgreSQL connection |
| `NEXTAUTH_SECRET`, `NEXTAUTH_URL` | Auth |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google sign-in |
| `QR_SECRET` | Signs QR links and hashes IPs |
| `FACTORY_SECRET` | Factory scanner request signing |
| `CRON_SECRET` | Protects the daily fraud job |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Rate limiting |
| `NEXT_PUBLIC_APP_URL` | Public base URL used in QR codes and email links |
| `RESEND_API_KEY` | Optional. Resend key for transactional email |
| `EMAIL_FROM` | Optional. Sender, e.g. `VerifyChain Africa <notifications@mail.verifychain.africa>`, on a domain verified in Resend |
| `EMAIL_REPLY_TO` | Optional. Where replies go (default `support@verifychain.africa`) |
| `TEAM_NOTIFY_EMAIL` | Optional. Staff inbox for new applications and contact requests (comma-separated) |

Helper scripts live in `scripts/` (create an admin, seed a manufacturer, seed scan logs).
