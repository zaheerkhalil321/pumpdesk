# Plan: operator marks cash or check payment (with check photo)

## Goal

On the work ticket, the operator records whether the customer paid on site:

- **None**: no payment collected (the default).
- **Cash**: optional amount.
- **Check**: optional amount and check number, plus a **required photo of the check**.

Dispatch sees this on the ticket and on the order in the web app, with the check photo, so they know which check belongs to which order.

## Repos

- Web and database: `/Users/mzaheer/Downloads/working-projects/pumpdesk` (Next.js 16, Supabase). Read `AGENTS.md` first.
- Mobile: `/Users/mzaheer/Downloads/working-projects/pumpdesk-operator-app/mobile` (Expo, expo-router).

## Rules (must follow)

- Do NOT run `git commit` or `git push`. Leave all changes uncommitted.
- Do NOT install packages. `expo-image-picker` is already in the mobile app. Use it.
- Do NOT touch the live (hosted) Supabase database. Apply migrations locally only (`supabase migration up` or `supabase db reset`).
- Do NOT run prettier on mobile files.
- Web: Tailwind only, no inline styles, no hardcoded colors, shadcn/ui from `@/components/ui/`, lucide icons, no emojis, `react-hook-form` + `zod`.
- Mobile: colors only from `useTheme()`, no hex colors.
- Follow the existing **signature** feature as the pattern for everything here (table column, storage bucket, policies, upload, display). It is the closest working example.

## 1. Database (new migration)

File: `supabase/migrations/20261219120000_0048_ticket_payment.sql`

1. Enum `public.ticket_payment_method` with values `none`, `cash`, `check`.
2. Add columns to `public.work_tickets`:
   - `payment_method public.ticket_payment_method not null default 'none'`
   - `payment_amount numeric(12,2)` with a check that it is null or between 0 and 100000.
   - `check_number text` with a check that it is null or at most 40 characters.
   - `check_photo_path text` with a check, like `signature_path`, that it is null or equal to `company_id::text || '/' || job_id::text || '.jpg'`.
   - A table check: `payment_method = 'check' or check_photo_path is null`.
3. Storage bucket `check-photos`:
   - Private (`public = false`).
   - Size limit 5 MB.
   - Allowed types `image/jpeg` only.
   - Copy the insert style of the `signatures` bucket in `20261119120000_0019_operator_tables.sql` (line ~253).
4. Storage policies on `storage.objects` for `check-photos`:
   - Copy the four `signatures` policies (lines ~296–310 of the same file) and the helper `public.operator_can_use_signature`. Make a matching `public.operator_can_use_check_photo(name, writing)`.
   - Operator: may read and write only the file for their own job, and only while the ticket is not submitted.
   - Office staff of the same company: may read.
5. RPCs in `20261119130000_0020_operator_functions.sql`. Redefine them in the new migration with `create or replace` and copy the latest version of each:
   - `private.ticket_json`: return `paymentMethod`, `paymentAmount`, `checkNumber`, `checkPhotoPath`.
   - `public.save_work_ticket(p_draft jsonb)`: accept the same four fields. If the method is not `check`, set `check_number` and `check_photo_path` to null.
   - `public.submit_work_ticket(p_job_id uuid)`: refuse to submit if the method is `check` and `check_photo_path` is null. Use a clear error: "Take a photo of the check before sending the ticket."
6. Update `docs/pumpdesk-database.dbml` (the `work_tickets` table and the new enum).
7. Regenerate types: `supabase gen types typescript --local > src/types/database.types.ts`.

## 2. Mobile app

Files to read first:

- `app/(app)/(jobs)/[jobId]/ticket.tsx` (the ticket form)
- `app/(app)/(jobs)/[jobId]/signature.tsx`
- `src/api/supabase-api.ts`: see the signature upload around lines 140–170, and `SIGNATURE_BUCKET`
- `src/api/types.ts`, `src/api/supabase-mapping.ts`, `src/api/outbox.ts` (offline queue)
- `src/features/ticket-schema.ts`

Changes:

1. **Types and mapping:** add `paymentMethod: 'none' | 'cash' | 'check'`, `paymentAmount`, `checkNumber` and `checkPhotoUri` (local) / `checkPhotoPath` (saved) to the draft and ticket types. Map them to and from the RPC JSON.
2. **Schema:** in `ticket-schema.ts`, a check payment needs a photo before submit. The amount is optional, a number of 0 or more.
3. **UI:** on the ticket screen, add a new section "Payment collected" after the existing fields and before the signature.
   - A 3-way segmented control: **None / Cash / Check**. Copy the style of the Appearance control in `src/components/profile/AppearanceRow.tsx`.
   - Cash: an amount field (decimal keyboard, `$` prefix).
   - Check: an amount field, a check number field, and a **"Take photo of check"** button.
     - Use `ImagePicker.launchCameraAsync` (quality 0.6, JPEG).
     - Offer "Choose from library" too. The simulator has no camera, so this is needed for testing.
     - Ask for camera permission. If it is denied, show a message with a link to Settings.
   - After a photo: show a thumbnail with "Retake" and "Remove". Tap the thumbnail to view it full size (reuse `src/components/profile/PhotoViewer.tsx`).
   - Put the new UI in its own component: `src/components/job/PaymentSection.tsx`.
4. **Upload:** in `supabase-api.ts`, do it like the signature upload.
   - Upload to bucket `check-photos` at path `<companyId>/<jobId>.jpg` with `upsert: true` and `contentType: 'image/jpeg'`.
   - Then save `checkPhotoPath` in the draft.
   - It must also work through the offline outbox, like the signature does.
5. **Show it on the job:** in `src/components/job/WorkTicketCard.tsx`, show "Paid by cash $X" or "Paid by check #123 $X".
6. **Tests** (jest), in `tests/`:
   - The schema rejects check without a photo and accepts cash without one.
   - Mapping round-trip for the new fields.
   - Update `tests/supabase-api.test.ts` for the photo upload path.

## 3. Web app (dispatch)

Files to read first:

- `src/features/tickets/server/queries.ts`: the select list on line ~12, and `hasSignature`
- `src/components/tickets/ticket-detail.tsx`, `ticket-signature.tsx`, `order-ticket-card.tsx`, `tickets-table.tsx`

Changes:

1. **Queries:** add `payment_method, payment_amount, check_number, check_photo_path` to the select. Make a signed URL for the check photo the same way the signature URL is made: server side, about 10 minutes.
2. **New component** `src/components/tickets/ticket-payment.tsx`:
   - A "Payment" row: "None", "Cash · $250.00" or "Check #1042 · $250.00".
   - For a check: a thumbnail. Clicking it opens the photo large in a shadcn `Dialog`.
   - Use it in `ticket-detail.tsx` and `order-ticket-card.tsx`, so it appears on the order too.
3. **Tickets table:** add a small "Payment" column with a lucide icon: `Banknote` for cash, `FileCheck` for check, and a dash for none.
4. Dates and money: use the existing formatters. Times go through `date-fns-tz` in `America/Chicago`.

## 4. Done checklist

Web repo:

- `npm run lint`: 0 errors, 0 warnings
- `npx tsc --noEmit`
- `npm run build`
- `npm run test:unit`

Mobile:

- `npx tsc --noEmit`
- `npx eslint src app`
- `npx jest`

## 5. How to test by hand (local)

1. Apply the migration locally (`supabase migration up`). Start the web dev server and Metro.
2. Simulator: sign in as Dave and open today's job (Granite State Builders). Go through the steps to the ticket.
3. Choose **Check**. Type amount 250 and check number 1042. Tap "Take photo of check", choose "Choose from library", and pick any photo.
   - To add a test photo to the simulator: `xcrun simctl addmedia booted ~/Desktop/check.jpg`
4. Try sending without a photo first. It must be blocked with the message.
5. Add the photo, sign, and send the ticket.
6. Web, as office staff: open Tickets, then this ticket. You should see "Check #1042 · $250.00" and the photo, and the photo opens large. Open the order: the same payment row shows.
7. Repeat on another job with **Cash**: no photo is asked for, and the web shows "Cash".
8. Security check: as another operator, try to read `check-photos/<company>/<Dave's job>.jpg`. It must fail.
9. Before finishing, delete any pending rows in `notification_deliveries` made by the tests, so no real SMS is sent.
