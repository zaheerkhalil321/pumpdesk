# Jessie's feedback, Dec 12: build plan

Ten changes from the client (Jessie Black, Midcoast Concrete Pumping). Two codebases:

- **Web dashboard + database:** `/Users/mzaheer/Downloads/working-projects/pumpdesk` (Next.js 16, Supabase). Follow its `AGENTS.md`.
- **Operator phone app:** `/Users/mzaheer/Downloads/working-projects/pumpdesk-operator-app/mobile` (Expo 58, React Native). Follow its `AGENTS.md`.

Read this whole file before writing code. If something here is wrong about the code (a file moved, a name differs), follow the code and say so in your report. Do not guess about product decisions: they are made below.

## Hard rules (both codebases)

- Never run `git commit`, `git push`, `git stash`, `git checkout -- <file>` or anything that changes git history or discards changes. Leave every edit uncommitted.
- Never install packages (`npm install`, `npx expo install`).
- Never touch the hosted database (`--linked`), never deploy (`vercel`), never send a real text message. Local database only.
- Do not edit `src/components/auth/login-form.tsx`, `src/lib/auth/guard.ts` or `docs/customer-notifications-plan.md` in the web repo. They hold someone else's unfinished work.
- Web style rules: no inline styles, no hardcoded colors, theme tokens and Tailwind classes, `cn()`, lucide icons, no emojis, react-hook-form + zod for forms, `authedAction` for server actions, small single-purpose components (do not grow `lists-settings-tab.tsx` further: new tabs go in their own files).
- Dates: format in the order's own timezone (`date-fns-tz`), as the existing code does.
- Write unit tests for every pure helper you add (vitest on web, jest on mobile) and pgTAP tests for every new table or rule.

## Done means (web)

`npm run lint` (0 errors, 0 warnings), `npx tsc --noEmit`, `npm run build`, `npm run test:unit` all pass, and `supabase test db` passes for your new test files. (Tests `0004` and `0005` already fail before your change; leave them.)
Local DB: apply with `supabase migration up --local`, then regenerate types with `npm run db:types`.

## Done means (mobile)

`npx expo lint`, `npx tsc --noEmit` and `npx jest` (not the live config) all pass.

---

# Part A: web dashboard + database

## A1. Travel time between two jobs on the same pump (Jessie's point 1)

**Problem.** Two jobs for the same pump on the same day, a few streets apart in Camden, ME. The second job shows "Travel 30 min". Cause: `travelMinutesFor()` in `src/features/orders/server/actions.ts` always drives from the operator's yard / the pump's branch / the shop (`driveOrigin()`), never from the job before. If Google has no answer it falls back to `DEFAULT_TRAVEL_MINUTES` (30).

**Change.**
1. When an order is created or updated, find the job before it on the same pump: same `equipment` (pump), same `service_date`, not cancelled, not deleted, the latest `scheduled_start` that is earlier than this job's start. If there is one, the drive origin is that job's `site_label`, and set `linked_to_previous = true`. If there is none, keep today's origin (yard / branch / shop) and `linked_to_previous = false`.
   - The pump is how jobs are tied together on the board (`findTravelClash` and `previousBlock` in `src/features/orders/travel.ts` already work per pump). Reuse `previousBlock` or write a small pure helper next to it, with tests.
   - If the dispatcher sent `travelMinutes` or `linkedToPrevious` explicitly, respect what they sent.
2. After an order is created, moved (time or pump), or cancelled/deleted, recalculate the travel time of the **next** job on that pump that day (it may now drive from a different place). One extra Google lookup at most; do it in `after()` from `next/server` so the dispatcher does not wait. Skip it if nothing about pump/date/time/address changed.
3. Recalculate drive time when the date, pour time or pump changes, not only when the address changes (today `updateOrder` only asks Google when `siteLabel` changes).
4. Unit tests: picking the previous job (same pump only, same day only, ignores cancelled, ignores itself, earlier start only).

## A2. Stop the "operator will run your pump" text to customers (Jessie's point 3)

Today, dispatching a job sends the customer `operator_details` ("Hi Jessie, Rob Black will run your pump for ORD-1022…"). Jessie wants it gone. The customer should get a text when the operator is **on the way**: that already exists as `pump_en_route` (fires on step `departed_shop` from the phone app). Keep it.

1. New migration: the dispatch trigger stops enqueueing `operator_details` (see `perform private.enqueue_customer_notification(new.id, 'operator_details')` in `supabase/migrations/20261121120000_0026_customer_notifications.sql`; find the latest version of that trigger function across all migrations and replace that one). Also make `private.notification_rule_enabled` default `operator_details` to off. Mark any `pending` `operator_details` deliveries as `skipped` with reason `rule_off`.
2. `src/features/notifications/events.ts`: `operator_details` becomes `automatic: false`, `defaultEnabled: false`, so the settings screen shows it with the existing "not sent automatically yet" treatment.
3. Check that `pump_en_route` really goes out end to end (trigger on `job_step_events` insert -> delivery row -> sender). Change its text to read naturally for "on the way" and include the operator's name when there is one, e.g. `Hi Jessie, Rob Black is on the way to 24 Main St, Rockland with your pump for ORD-1022. - Midcoast Concrete Pumping`. Update the template tests.
4. pgTAP: dispatching no longer creates an `operator_details` delivery; `departed_shop` still creates a `pump_en_route` one.

## A3. Text the operator when a job is dispatched (Jessie's point 4)

When an admin or dispatcher presses **Dispatch** (`updateOrder` with `dispatch: true`, called from `src/components/schedule/order-dossier-popover.tsx`), text the assigned operator with a link that opens the job in the phone app so they can acknowledge it.

1. **Who:** the operator assigned to the job (`employees.phone`, E.164). No phone -> no text, and log a warning.
2. **When:** right after the dispatch succeeds, in `after()`. Only on the change to dispatched, not on every save. Re-dispatching the same job after a change may text again; that is fine.
3. **Sending:** reuse `sendSms` (`src/features/sms/server/twilio.ts`) and write the same `sms_messages` log row the customer texts write, so it shows in the order's message history. Without Twilio keys it must only log (dry run), exactly like the existing sender. Never send from the browser.
4. **Text:**
   `Midcoast Concrete Pumping: new job ORD-1023 on Sat, Dec 12. Leave by 8:05 AM, on site by 8:30 AM, pour at 9:00 AM, Main Street Garage. Open it to acknowledge: https://pumpdesk-xi.vercel.app/c/op/<jobId>`
   - Company name from the company row. Times in the order's timezone. Drop the arrive-by part when there is none. The site part is `job_name` if set, else `site_label`, clipped to 60 chars. Never clip the link.
   - Put the pure text builder in `src/features/notifications/` next to `templates.ts`, with tests.
   - The link base comes from the same place the customer confirmation link gets it (`confirmationBaseUrl()` in `src/features/confirmations/link.ts`).
5. **The link page:** new public page `src/app/c/op/[jobId]/page.tsx`. It lives under `/c` because `/c` is already public in `src/lib/auth/guard.ts` (do not edit that file).
   - It shows nothing about the job (no customer, no address): only the PumpDesk logo, "Open this job in the PumpDesk app", a big button linking to `pumpdesk://job/<jobId>`, and on load it tries to open that link once. Under the button, small text: "Don't have the app? Ask dispatch."
   - Validate `jobId` is a UUID; anything else shows the same page without the button.
   - Check that `/c/op/...` does not clash with the existing `/c/[token]` route.

## A4. Equipment & supplies from an inventory list (Jessie's point 6)

Today "Equipment & supplies" on the order form is free text plus a quantity, saved in `jobs.extra_items` (JSON `[{name, quantity}]`). Settings -> Lists -> Inventory shows fake demo cards. Jessie wants a real inventory list in settings, and the order form picks from it.

1. **Check `docs/pumpdesk-database.dbml` first**, then add the table there too.
2. **Table `inventory_items`** (new migration): `id uuid pk default gen_random_uuid()`, `company_id uuid not null default private.company_id()` (FK companies), `name text not null` (1-60 chars), `quantity_kind text not null check in ('length', 'count')`, `is_active boolean not null default true`, `sort_order int not null default 0`, `created_at`, `updated_at` (with the `private.set_updated_at()` trigger). Unique `(company_id, lower(name))`.
   - RLS like the other company lists: every signed-in role of the company reads; `owner` and `admin` insert/update. No delete (soft delete with `is_active`). Use column grants like migration 0035.
   - Seed, for every existing company and for every company created later (find how a new company gets its defaults, e.g. a trigger or the signup function, and hook in there), in this order:
     5" Hose, 4.5" Hose, 4" Hose, 3.5" Hose, 3" Hose, 2.5" Hose, Hose Saucers, 2" Hose, 2" Pipe, 3" Pipe, 4" Pipe, 5" Pipe.
     All hose and pipe items are `length`; Hose Saucers is `count`.
   - pgTAP tests: seed exists, other company can't read, dispatcher can't write, admin can add and deactivate.
3. **Order line format** in `jobs.extra_items`: `[{ itemId: uuid | null, name: string, quantity: number, unit: 'ft' | 'm' | 'count' }]`.
   - Old rows `{name, quantity}` must still read: treat them as `itemId: null, unit: 'count'`. Update `parseExtraItems` in `src/features/orders/mappers.ts` and the zod schema in `src/features/orders/schemas.ts`, with tests for both shapes.
   - Keep the stored `name`, so an item renamed or made inactive later still shows correctly on old orders.
4. **Order form** (`src/components/orders/order-form.tsx`, "Equipment & supplies" card): each row is
   - Item: a select of the company's **active** inventory items (`AppSelect`). If the order already has an item that is now inactive or a free-text item, keep it as an option so editing the order does not lose it.
   - Quantity: a number input. For `length` items, a small `ft` / `m` select next to it (default `ft`); for `count` items, the label "qty" and whole numbers only.
   - "+ Add item" and the remove button stay. Pull the card out into its own component file (e.g. `src/components/orders/equipment-supplies-card.tsx`).
   - Load the active items with the other form options (`getOrderFormOptions` in `src/features/orders/server/queries.ts`).
5. Show the items with their unit wherever extra items are shown today (order detail view, dossier if it shows them): e.g. `4" Hose — 150 ft`, `Hose Saucers — 3`.
6. **Settings -> Lists -> Inventory**: replace the demo cards with the real list, in its own file (e.g. `src/components/settings/inventory-list-tab.tsx`), same layout as the other lists (see A5): search, Status filter, table with Name, Type (Length / Count), Status pill, and an edit action. "+ Add item" button top right. Add/edit dialog: Name, Type (Length in ft/m, or Count), and a `StatusSwitch` for Active (reuse `src/components/ui/status-switch.tsx`). Only owner/admin see add/edit. Server actions in a new `src/features/inventory/` feature folder (`schemas.ts`, `types.ts`, `server/actions.ts`, `server/queries.ts`) following the suppliers feature as the pattern.

## A5. All lists in Settings -> Lists look like Pour types (Jessie's point 7)

`src/components/settings/lists-settings-tab.tsx` has four sub-tabs: Concrete suppliers, Pour types, Tags, Inventory. Jessie wants all of them laid out like Pour types: **search on the left with a placeholder** ("Search suppliers", "Search pour types", "Search tags", "Search inventory"), **everything else (Status filter, sort) on the right**.

- Make one small shared component (e.g. `src/components/settings/list-toolbar.tsx`) and use it in all four tabs, so they can't drift apart again. Keep the add button where Pour types has it.
- On small screens the search goes full width on its own row and the filters wrap under it.

## A6. Bug: can't change Active/Inactive for Pour types and Tags (Jessie's point 8)

The supplier edit dialog has a `StatusSwitch`; the pour type and tag dialogs don't, so their status can't be changed. Add the same `StatusSwitch` to the pour type and tag add/edit dialogs and save it through `updatePourType` / `updateTag` in `src/lib/settings-store.ts`. Status filter must then show them correctly.

Note in your report: pour types and tags are stored in the browser only (`localStorage`), not in the database. Do not move them to the database in this task.

## A7. Week view on the schedule board (Jessie's point 9)

The Day / Week / List toggle on the schedule board (`src/components/schedule/schedule-toolbar.tsx`, `schedule-board.tsx`) does nothing for Week: it still shows the day grid. Jessie: no hour-by-hour grid, a view with a card per job for the week.

1. Keep the view in the URL (`?view=week`, with `nuqs` or the existing search params) so a refresh keeps it. `src/app/(app)/schedule/page.tsx` loads the week's jobs (Monday to Sunday of the open date, company timezone) only when `view=week`. Add a query next to `listSchedule` in `src/features/orders/server/queries.ts` that returns the week's bookings (on a pump or not), using the same `toBooking` mapper.
2. New component `src/components/schedule/week-board.tsx`: seven day columns on wide screens (`lg:grid-cols-7`), stacked day sections on small screens. Each day: heading with weekday + date and the job count; today highlighted with the brand color; an empty day shows a muted "No jobs". Each job is a compact card: pour time, customer, job name or site, pump code (or "Unassigned"), operator first name, yards, and the status badge the board already uses. Sorted by pour time.
3. Clicking a card opens the existing order dossier popover (`handleBookingClick`). The pump filter and search box filter the week view too. The week arrows / date picker move the week.
4. Day and List views behave exactly as before.

---

# Part B: operator phone app

All files are under `/Users/mzaheer/Downloads/working-projects/pumpdesk-operator-app/mobile`.

## Data the app gets (contract with Part A)

Part A adds these fields to the job JSON returned by the `operator_job` and `operator_jobs` database functions (web repo, a new migration that replaces those functions; their current version is in `supabase/migrations/20261119130000_0020_operator_functions.sql` or a later migration):

```json
"powerLines": true,                 // jobs.lines_on_site
"unfoldSide": "Driver side" | null, // jobs.unfold_side
"equipment": [ { "name": "4\" Hose", "quantity": 150, "unit": "ft" } ]  // jobs.extra_items; unit 'ft' | 'm' | 'count'
```

`notesForOperator` (jobs.site_instructions, "Jobsite instructions") already exists. **Part A owns that migration** (add it as A8 below). Part B maps the new fields in `src/api/supabase-mapping.ts` and `src/api/types.ts`, treating missing fields as `false` / `null` / `[]` so the app still works against an older database.

## A8 (web repo, done by the Part A worker). Job JSON for the phone

New migration replacing `public.operator_job` and `public.operator_jobs` (keep everything they return today) and adding `powerLines`, `unfoldSide`, `equipment` as above. `equipment` reads both old and new `extra_items` shapes (old rows: unit `count`). Keep the grants. pgTAP: an operator sees the new fields on their own job.

## B1. Remove "View upcoming jobs" (Jessie's point 2)

`app/(app)/(jobs)/index.tsx` empty state: remove the "View upcoming jobs" button (the Today / Upcoming tabs are right above it). Keep Text Dispatch / Call Dispatch. Remove it from `app/dev/components.tsx` too.

## B2. Text must fit when the phone's text size is large (Jessie's point 2)

Jessie's operator has a large text size on his phone and words almost don't fit.

1. Go through every screen (Jobs list + job card, job screen, work ticket, time clock, profile, sign-in) and make layouts survive large text: no fixed `height` on anything holding text (use `minHeight` + padding), no `numberOfLines={1}` on labels that matter (button labels, names, addresses, times) unless there is a wrap fallback, rows that put two things side by side must wrap or stack.
2. Two buttons side by side (e.g. Text Dispatch / Call Dispatch, segmented Today / Upcoming): when `useWindowDimensions().fontScale >= 1.3`, stack them vertically and full width. Put that check in one small hook (e.g. `src/hooks/useLargeText.ts`) and reuse it.
3. Keep `AppText`'s `maxFontSizeMultiplier` cap (1.4) as is; do not turn font scaling off.
4. Add a jest test that renders the job card and the empty state with a large `fontScale` mocked and checks the buttons are stacked.

## B3. Special instructions the operator must check off before Acknowledge (Jessie's point 5)

If a job has **any** of: power lines = yes, an unfold side, jobsite instructions, or equipment & supplies, show a **Special instructions** block to the operator:

- On the **job card** in the Jobs list (Today and Upcoming): a compact version (a warning-colored row per item: "Power lines on site", "Unfold: Driver side", the jobsite instructions text clipped to 3 lines, "Equipment: 4\" Hose 150 ft, Hose Saucers 3").
- On the **job screen** (`app/(app)/(jobs)/[jobId]/index.tsx`): the full version. Replace / extend `src/components/job/SiteInstructionsCard.tsx` into a `SpecialInstructionsCard` that lists all four kinds; keep the warning styling it has today.
- Under it, a `Checkbox` (existing `src/components/ui/Checkbox.tsx`): "I have read the special instructions for this job".
- The **Acknowledge** button is disabled until that box is ticked, on both the card and the job screen. Ticking on one place counts for the other (keep it in the job's local state / React Query cache keyed by job id, reset if the instructions change). Disabled Acknowledge shows a short hint under it: "Read and check the special instructions first."
- A job with none of the four: no block, no checkbox, Acknowledge works as today.
- After acknowledging, the block stays visible (read-only, checkbox shown ticked).
- Pure helper `hasSpecialInstructions(job)` / `specialInstructionLines(job)` in `src/features/` with jest tests.

## B4. Pour time and arrive-by time, before and after Acknowledge (Jessie's point 10)

On the job screen (header area under the job name, and in the "Arrive at shop by / Pump" row) always show **both** "Arrive at shop by" and "Pour starts", before and after the job is acknowledged. Same on the job card (it shows the pour time today; add arrive-by when there is one). Times in the job's timezone, as the app already does. If `arriveShopBy` is null, show only the pour time.

## B5. Open a job from the dispatch text (Jessie's point 4, phone side)

The dispatch text links to a web page that opens `pumpdesk://job/<jobId>` (scheme `pumpdesk` is already in `app.json`).

- Add a route `app/job/[jobId].tsx` that sends the user to the job screen `/(app)/(jobs)/[jobId]` (use `Redirect` from expo-router). If the user is signed out, the existing auth flow takes over; after sign-in landing on the Jobs list is fine.
- Check the Expo 58 router docs for how deep links map to routes before writing it (see `AGENTS.md`).
- Jest test for the route's redirect target if practical.

---

# What to report back

For each point (A1-A8, B1-B5): done / partly / not done, the files changed, and anything you could not verify. List every migration file you added. Paste the final output lines of each quality gate.
