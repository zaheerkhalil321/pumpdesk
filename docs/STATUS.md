# PumpDesk status

Last updated: 2026-12-29. Read this before starting work. Update it when something goes live, is finished, or is decided.
Keep it under 50 lines, and only write what the code and git history don't already say. No passwords, keys or customer data.

## Where things are

| Part | Code | State |
|---|---|---|
| Dashboard | this folder, branch `feature/v1-step-4-feedback` | Live at https://pumpdesk-xi.vercel.app. Everything in this folder up to 2026-12-29 is live, including where each truck is now, on the schedule and the Map page, from the operator's steps (not GPS). The Map page shows OpenStreetMap until `NEXT_PUBLIC_GOOGLE_MAPS_KEY` is set (a browser key locked to our sites and the Maps JavaScript API; `NEXT_PUBLIC_GOOGLE_MAP_ID` for our own style), then Google Maps. Pushed but not live yet: the time line no longer shows through a pump's name on hover, and coming back to the schedule shows the board as last seen (TanStack Query, in memory only) until the new data arrives; Orders and Tickets are next if it works out |
| Database | `supabase/migrations` | Live up to `0059_growth_limits` |
| Operator phone app | branch `feature/operator-app`, folder `mobile/` (checked out beside this one as `pumpdesk-operator-app`) | Works in development. Not on the operators' phones: no release build yet |

`main` is old. Don't start work from it or deploy it.

## Be careful

- **The live site sends real text messages to customers.** Never create, save, dispatch or confirm an order there to test something. Looking at pages is fine.
- `npm run dev` also sends real texts when `.env.local` has Twilio keys.
- To test without texts, start the server with the Twilio keys empty (`TWILIO_ACCOUNT_SID= npm run dev`). A local production build also needs `TWILIO_DRY_RUN=true`. That setting alone does not stop texts when the keys are there.
- Going live, committing and pushing each need the user's clear yes, every time.
- Live has no test operator: the developer's operator login was removed on 2026-12-23. Testing the phone app on live needs a new one.

## Going live

1. Back up the live data first if the database changes. Keep the backup out of the repo: it holds customer data.
2. `vercel deploy --prod --skip-domain --yes` builds the site without switching to it.
3. `supabase db push --linked --dry-run`, check the list, then run it again without `--dry-run`.
4. `vercel promote <url from step 2> --yes`, then open the main pages and check for errors.

With no database change, `vercel deploy --prod --yes` is enough.

## Decided with the client

- Trucks and operators are one shared list. A branch is their default and a filter, never a limit on booking.
- A job on another branch's truck shows on both boards, with "Booked by" on the truck's own board.
- Later, not now: choosing which branches a role can see, only the booking branch editing its job, and the operator's home branch board.

## Waiting for a decision

- Pumps edited before 2026-12-21 may have a made-up $195 rate or 4 hour minimum saved: the client needs to check them.
- Hide the unfinished Invoices page (the Map page shows trucks now), and mark Settings > Pricing "Coming soon"?
- New packages: photo resizing, crash reports, secure storage for the phone sign-in.
- App release: Expo, Apple and Google accounts, the final domain, and working Terms and Privacy links.
- A paid Vercel plan. The AI review check on GitHub fails until it gets an OpenAI key or is removed.
