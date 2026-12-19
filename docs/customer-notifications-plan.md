# Customer notifications: build plan

Read this whole file before writing code. Follow it. If something is unclear or missing, stop and ask; do not guess.

## Goal

The client (Jessie, Midcoast Concrete Pumping) wants automatic text messages to the customer side of an order
when the job moves along. Today the screens exist but are fake: the toggles live in a client-side store
(`src/lib/settings-store.ts`), nothing is saved in the database, and nothing is sent automatically.

When this is done:

1. The notification settings are saved in the database and work:
   - **Company level** (Settings > Notifications, "Customer notifications" list): which messages the company sends.
   - **Customer level** (customer page > "Contact notification preferences"): on/off per customer. A customer
     with no choice of its own follows the company setting.
2. Four messages are sent **automatically** by text, each only when every check passes:

| Event code | Message | Fires when | Source of the event |
|---|---|---|---|
| `order_confirmation` | Order confirmation | the order's `booking_status` becomes `confirmed` (from any other status) | dashboard (`update_job` / `book_job`) |
| `operator_details` | Operator details | `dispatch_status` becomes `dispatched` | dashboard (Dispatch button) |
| `pump_en_route` | Pump en route | a `job_step_events` row with step `departed_shop` is inserted | operator phone app (`record_job_step`) |
| `work_ticket_review` | Work ticket review | a `work_tickets` row's status becomes `submitted` | operator phone app (`submit_work_ticket`) |

3. The other two toggles (`pre_work_authorization`, `missing_job_details`) are saved like the rest, but nothing
   sends them yet. Their rows show a small muted note "Not sent automatically yet".

## Decisions already made (do not change)

- **Recipient:** every job contact on the order (`job_contacts`, role `job_contact`) that has a phone. If the
  order has no job contact with a phone, send to the customer's main phone (`customers.phone`). If neither
  exists, the delivery is recorded as `skipped` with reason `no_phone`.
- **Channel:** text only. Work ticket review is a short text summary for now (no email provider yet).
- **Defaults** (when a company has no saved rule): `order_confirmation`, `operator_details`, `pump_en_route`,
  `work_ticket_review` = on; `pre_work_authorization`, `missing_job_details` = off.
- **Once per order per event per recipient.** A message never goes twice. If the order is cancelled, or the
  setting was switched off, before the text goes out, it is not sent (`skipped`).
- **Sending happens on the server only**, never in the browser. Twilio keys never reach the client.
- Both web roles that may change company rules: `owner`, `admin`. Roles that may change a customer's
  preferences: `owner`, `admin`, `dispatcher`, `office`.

## Architecture

```
event (dashboard or phone app)
  -> DB trigger calls private.enqueue_customer_notification(job_id, event)
       checks: company rule on, customer pref on, finds recipients with a phone
       inserts notification_deliveries rows (status 'pending'), duplicates ignored
  -> sender (Node, server only) claims pending rows, re-checks, renders the text,
     sends through Twilio (src/server/twilio.ts), logs to sms_messages, marks the row sent/failed/skipped
```

The sender runs in two ways:
1. **Right away** after a dashboard action that can fire an event (confirm, dispatch): call the processor with
   Next.js `after()` from `next/server`, so the dispatcher does not wait.
2. **Every minute** for events from the phone app (they do not go through Next.js): a protected route
   `POST /api/notifications/run`, called by Supabase `pg_cron` + `pg_net` (both extensions are available).

## 1. Database (one migration: `supabase/migrations/20261121120000_0026_customer_notifications.sql`)

Follow the patterns of the existing migrations (RLS with `(select private.company_id())`, `private.has_role`,
`company_id` defaults to `private.company_id()`, composite foreign keys `(company_id, id)`, `log_activity` and
`set_updated_at` triggers where the table is user-edited).

1. Event codes: a check constraint (or enum `notification_event`) with the six codes above.
2. `notification_rules` (company level): `company_id`, `event`, `enabled boolean`, `updated_at`; primary key
   `(company_id, event)`. RLS: read own company; insert/update `owner`, `admin`. No row = default (see above).
   Write a helper `private.notification_rule_enabled(company_id, event) returns boolean` that applies the defaults.
3. `customer_notification_prefs`: `company_id`, `customer_id`, `event`, `enabled boolean`, `updated_at`; primary
   key `(customer_id, event)`; foreign key `(company_id, customer_id)` to customers. RLS: read own company;
   write `owner`, `admin`, `dispatcher`, `office`. No row = follow the company rule.
4. `notification_deliveries` (the outbox and the log of automatic texts):
   `id`, `company_id`, `job_id`, `event`, `contact_id` (nullable), `customer_id` (nullable, for the main-phone
   fallback), `to_phone` (E.164, copied at enqueue), `status` (`pending`, `sending`, `sent`, `failed`, `skipped`),
   `skip_reason` text, `attempts int default 0`, `next_attempt_at timestamptz default now()`,
   `sms_message_id` (nullable, the `sms_messages` row), `created_at`, `processed_at`.
   Unique per order, event and recipient (use a unique index on `(job_id, event, coalesce(contact_id, customer_id))`).
   RLS: office roles read their company's rows; nobody writes directly (only the functions below).
5. `private.enqueue_customer_notification(p_job_id uuid, p_event text)` security definer:
   returns early when the company rule or the customer pref is off, or the job is cancelled; otherwise inserts
   one `pending` row per recipient (rule above) with `on conflict do nothing`.
6. Triggers that call it (security definer trigger functions, `search_path = ''`):
   - `jobs` after insert or update of `booking_status`: new value `confirmed` and old value not `confirmed`
     -> `order_confirmation`. (Insert with status `confirmed` counts too.)
   - `jobs` after update of `dispatch_status`: becomes `dispatched` -> `operator_details`.
   - `job_step_events` after insert with step `departed_shop` -> `pump_en_route`.
   - `work_tickets` after update of status (and after insert) when it becomes `submitted` -> `work_ticket_review`.
   An enqueue error must never break the user's action: catch and ignore inside the trigger function.
7. `public.claim_notification_deliveries(p_limit int)` security definer, **executable only by `service_role`**:
   marks up to `p_limit` rows `pending` with `next_attempt_at <= now()` as `sending` (use
   `for update skip locked`), increments `attempts`, and returns them with what the sender needs (job number,
   timezone, service date, scheduled start, site, customer name, contact first name, operator name and phone,
   pump code, ticket yards and pump hours). Also returns rows stuck in `sending` for more than 10 minutes.
8. `public.finish_notification_delivery(p_id uuid, p_status text, p_sms_message_id uuid, p_reason text)`
   security definer, `service_role` only: sets the final status. On `failed` with `attempts < 3`, puts it back
   to `pending` with `next_attempt_at = now() + attempts * interval '5 minutes'`.
9. `sms_messages`: add `notification_event text` (null for texts sent by hand) and allow `recipient_kind`
   `customer` (already allowed by 0017). `sent_by` stays null for automatic texts.
10. Scheduling: in the same migration, enable `pg_cron` and `pg_net` (`create extension if not exists ...`) and
    schedule a job every minute that `net.http_post`s to the URL and bearer secret stored in Supabase Vault
    under the names `notifications_run_url` and `notifications_run_secret`. If either secret is missing the job
    does nothing. Do NOT put real URLs or secrets in the migration.
11. Tests: `supabase/tests/0008_customer_notifications.test.sql` (pgTAP) covering defaults, company rule off,
    customer pref off, the main-phone fallback, `no_phone` skip, no duplicates, cancelled job, each of the four
    triggers, RLS (another company cannot read or write), and that `claim_` / `finish_` refuse the
    `authenticated` role.
12. Regenerate types: `npm run db:types`.

## 2. Server code

- `src/server/supabase-admin.ts` (`import 'server-only'`): a service-role client from `SUPABASE_SECRET_KEY`
  (or `SUPABASE_SERVICE_ROLE_KEY`) and `NEXT_PUBLIC_SUPABASE_URL`. Used only by the processor. Never imported by
  client code. Returns null when the key is not set.
- `src/features/notifications/`:
  - `events.ts`: the six codes, labels, "when" text, defaults, and which four are sent automatically.
  - `templates.ts` (pure, unit-tested): one function per event that returns the text (max 320 characters), in the
    order's timezone. Keep them short and plain, signed with the company display name. For example:
    - order_confirmation: "Hi Dave, your concrete pump for ORD-1524 is confirmed for Thu Nov 19 at 7:00 AM,
      24 Main St, Rockland. - Midcoast Concrete Pumping"
    - operator_details: "Hi Dave, Rob Black will run your pump for ORD-1524. Operator phone (207) 555-0100."
    - pump_en_route: "Hi Dave, the pump for ORD-1524 has left the yard and is on its way to 24 Main St."
    - work_ticket_review: "Hi Dave, the pour for ORD-1524 is done: 36.5 yd³ pumped, 2.2 pump hours. Thank you!"
  - `server/queries.ts`: read company rules and a customer's prefs (merged with defaults) for the screens.
  - `server/actions.ts`: `setNotificationRule` (owner, admin) and `setCustomerNotificationPref` (owner, admin,
    dispatcher, office), using `authedAction` and zod schemas, like the other features.
  - `server/process-deliveries.ts`: `processNotificationDeliveries(limit = 25)`: claims rows with the admin
    client, re-checks (job not cancelled, rule and pref still on, phone still valid, for operator_details an
    operator is still assigned), renders the template, calls `sendSms` from `src/features/sms/server/twilio.ts`,
    inserts an `sms_messages` row (with `notification_event`), then calls `finish_notification_delivery`.
    With no Twilio keys `sendSms` returns `dry_run`: treat it as `sent` but keep `status = 'dry_run'` in
    `sms_messages`, so local testing never sends real texts.
- `src/app/api/notifications/run/route.ts`: `POST` only, requires `Authorization: Bearer <NOTIFICATIONS_RUN_SECRET>`
  (constant-time compare), calls the processor, returns counts. 401 otherwise.
- Call the processor with `after()` in the order actions that can fire an event: confirming an order
  (`bookingStatus: 'confirmed'` in `updateOrder`, and booking with status confirmed) and dispatching.
- Add the new env names (no values) to the README or `.env.example` if one exists:
  `SUPABASE_SECRET_KEY`, `NOTIFICATIONS_RUN_SECRET`.

## 3. Screens

- **Settings > Notifications** (`src/components/settings/notifications-settings-tab.tsx`): the "Customer
  notifications" list reads and saves `notification_rules`. Only owner/admin can switch them; others see them
  read-only. Keep the current look. Leave the office-alerts list as it is (out of scope), but do not let it pretend
  to save: if it only shows a toast today, leave it unchanged.
- **Customer page** (`src/components/customers/customer-notification-preferences.tsx`): reads and saves
  `customer_notification_prefs` for that customer. Each row shows On/Off; when the customer follows the company
  setting, say so in the small grey line (e.g. "When dispatched · Company default"). If the company has the
  message off, the row is off and disabled with "Off for the company".
- `pre_work_authorization` and `missing_job_details`: saved, with the note "Not sent automatically yet".
- **Order page**: in the existing messages/history area if there is one, or a small "Customer texts" card,
  list this order's `notification_deliveries` (event, recipient, status, time). Read only.
- Remove the fake `customerNotifications` data and its helpers from `src/lib/settings-store.ts` once nothing
  uses them. Delete `src/components/contacts/edit-notification-preferences-modal.tsx` if it is still unused.

## 4. Rules (must follow)

- Read `AGENTS.md` first and follow it (Tailwind only, no inline styles, `cn()`, theme tokens, small components,
  TypeScript strict, zod + react-hook-form for forms, America/Chicago is NOT assumed: use the order's timezone).
- **No new npm packages.**
- **Never** `git commit`, `git push`, `supabase db push`, deploy, or change the hosted database.
- **Never send a real text while testing.** Run every local test with Twilio unset, e.g.
  `TWILIO_ACCOUNT_SID= TWILIO_AUTH_TOKEN= TWILIO_FROM_NUMBER= npm run ...`, and check that `sms_messages.status`
  is `dry_run`. The repo's `.env.local` holds real Twilio keys.
- Apply the migration only to the local database (`supabase migration up --local`).
- The local seed's "today" jobs are on 2026-11-19; test `0005_operator_app.test.sql` #22 ("today's four") already
  fails because of that. Ignore that one failure; every other test must pass.
- There is a dev server on port 3000 that someone started against a different Supabase project: do not use or
  stop it. For browser checks, build with the local env (`set -a; . ./.env.development.local; set +a; npm run build`)
  and serve on another port with `next start -p 3100`, with the Twilio variables empty.

## 5. Definition of done

1. `npx tsc --noEmit`, `npm run lint` (0 errors, 0 warnings), `npm run test:unit`, `npm run build` all pass.
2. `supabase test db`: all pass except the known `0005` #22.
3. Shown in a browser (local, port 3100), as admin:
   - Settings > Notifications: switching a customer message off and reloading keeps it off.
   - A customer page: switching a message off for that customer and reloading keeps it off; a message the company
     turned off shows as off and disabled.
4. End to end on the local DB, with Twilio unset:
   - Confirm an order with a job contact: one `order_confirmation` delivery, `sms_messages` row with
     `status = 'dry_run'` and the right text; confirming again (or editing the order) does not add a second.
   - Dispatch it: one `operator_details`.
   - Insert a `departed_shop` step through `record_job_step` (as the seeded operator) or directly in SQL as
     postgres, then call `POST /api/notifications/run` with the secret: one `pump_en_route`.
   - Turn the customer's `work_ticket_review` off, submit a ticket: no delivery (or `skipped`).
   - A cancelled order sends nothing.
5. A short report: files changed, the migration, how each check went (real output, not guesses), and anything
   left undone.
