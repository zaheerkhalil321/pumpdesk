# Plan: mobile app shows server data first (saved copy only as a backup)

## Problem

The operator app often shows old data. Examples:

- Dispatch removed hose from an order. The phone still showed it.
- Dispatch reopened a work ticket. The phone still said "Submitted".

In both cases the phone kept the old data for up to 5 minutes, even with full signal.

Causes:

1. `src/lib/query-client.ts` sets `staleTime: 5 minutes`. During that time React Query never asks the server again.
2. The query cache is saved to the phone (`PersistQueryClientProvider` with `@pumpdesk/query-cache`). Closing and opening the app brings back the old data, and it still counts as fresh.
3. The job page `app/(app)/(jobs)/[jobId]/index.tsx` has no pull-to-refresh.
4. React Query is not told when the app comes back to the foreground or when the network returns. Both `focusManager` and `onlineManager` are unset.

## Goal

- **With signal:** every screen shows what the server has now. The app asks the server whenever a screen opens, the app comes back from the background, or the network returns.
- **Without signal:** the app still opens and shows the last saved data, with a clear "showing last saved info" note.
  - Operators work at rural Maine jobsites with no signal, so the saved copy stays, but only as a backup.
- Taps made offline (steps, clock in/out, ticket saves) keep going through the existing outbox (`src/api/outbox.ts`). Do not change the outbox.

## Repo and rules

- Mobile app: `/Users/mzaheer/Downloads/working-projects/pumpdesk-operator-app/mobile` (Expo, expo-router, TanStack Query v5).
- Do NOT run `git commit` or `git push`. Leave changes uncommitted.
- Do NOT install packages. `@react-native-community/netinfo` and all `@tanstack/*` packages are already installed.
- Do NOT run prettier on mobile files.
- Colors only from `useTheme()`, no hex colors.
- `app/(app)/(jobs)/[jobId]/ticket.tsx` is being changed for the payment feature. Keep edits there minimal (only what step 4 needs).

## Steps

### 1. Query defaults: `src/lib/query-client.ts`

- `staleTime: 0`. Data always counts as old, so every mount and focus asks the server, and the saved data shows meanwhile.
- Keep `gcTime` at 7 days, so the backup survives for offline use.
- `refetchOnMount: 'always'`, `refetchOnReconnect: true`, `refetchOnWindowFocus: true`.
- Keep `retry: 2`. Use `networkMode: 'offlineFirst'` so a query with no network shows saved data instead of hanging.
- Leave `useTicketExtras` with its own long `staleTime` (24 h). That list rarely changes.

### 2. App foreground and network: new file `src/lib/query-lifecycle.ts`

- Wire `focusManager` to `AppState`. When the app becomes `active`, call `focusManager.setFocused(true)`. This refetches every screen's active queries when the operator comes back from Maps, Phone and so on.
- Wire `onlineManager` to NetInfo: `onlineManager.setEventListener(setOnline => NetInfo.addEventListener(s => setOnline(!!s.isConnected)))`.
- Call this once from `app/_layout.tsx`, in a `useEffect` next to the `PersistQueryClientProvider`.

### 3. Refresh when a screen gets focus

- Make a small hook `src/hooks/useRefetchOnFocus.ts`. It takes a `refetch` function and calls it with `useFocusEffect` from expo-router. Skip the very first focus, since the mount already fetches.
- Use it on:
  - the Jobs list `app/(app)/(jobs)/index.tsx`
  - the job page `[jobId]/index.tsx`
  - the ticket screen `[jobId]/ticket.tsx`
  - the time clock `app/(app)/time-clock/index.tsx`
  - Profile, if it shows server data

This fixes the case where the operator goes back from the ticket to the job page and sees old data.

### 4. Pull-to-refresh on the job page and ticket

- `[jobId]/index.tsx`: add a `RefreshControl`, with the same style as the Jobs list in `app/(app)/(jobs)/index.tsx`. `Screen` already accepts a `refreshControl` prop.
  - On pull, refetch both `['jobs', jobId]` and `['ticket', jobId]`.
- `[jobId]/ticket.tsx`: same pull-to-refresh, refetching `['jobs', jobId]` and `['ticket', jobId]`.
  - Do NOT overwrite fields the operator is typing. If the form has unsaved edits, only refresh the job and status, not the form values.
- Jobs list pull-to-refresh: also invalidate `['jobs']` (every single-job query), not only the list.

### 5. A ticket reopened by dispatch

`ticket.tsx` stores form values in `useState` from `serverTicket` only on the first render.

- When the server ticket status changes from `submitted` to `draft`, the screen must become editable without leaving it.
- `isReadOnly` comes from `job.ticketStatus`, so steps 1–4 fix this once the job data is fresh. Check it by hand (see the test list below).

### 6. "Last saved info" note when offline

- `src/components/ui/OfflineBar.tsx` already exists. Check where it is shown.
- When offline, or when the last refetch failed, show a small note on the Jobs list, the job page and the ticket: "No signal. Showing info saved at 2:14 PM."
  - Take the time from the query's `dataUpdatedAt`.
  - Format it with the app's existing time formatter.
- With signal and fresh data, show nothing.

### 7. Old saved data from a previous version

- Add `buster: '2'` (or the app version) to `persistOptions` in `app/_layout.tsx`. Any cache saved by the old build is then thrown away once.
- Set `maxAge` to 7 days, the same as `gcTime`.

## Tests (jest, in `tests/`)

- `query-client`: defaults are `staleTime 0`, `refetchOnMount 'always'`, `gcTime` 7 days.
- `useRefetchOnFocus`: does not refetch on the first focus, and refetches on the second.
- Offline note: shows when `onlineManager.isOnline()` is false, and is hidden when online.
- Run `npx tsc --noEmit`, `npx eslint src app` and `npx jest`. All must pass.

## Manual test on the simulator (local Supabase)

Use the local database only. Dave Smith is the test operator. His test job is ORD-TEST4, id `dddddddd-0000-4000-8000-00000000c004`.

1. **Order change shows at once.**
   - Open the job page.
   - In the local DB, change the job's `extra_items` (for example, remove the hose).
   - Go to the Jobs list and back to the job. The change must show within a second or two, with no 5-minute wait.
2. **Pull-to-refresh.** Change something in the DB, then pull down on the job page. It updates.
3. **App returns from background.**
   - Open Maps from "Navigate", then change the job in the DB.
   - Come back to PumpDesk. The change is there.
4. **Reopened ticket.**
   - Submit the ticket, then in the DB set `work_tickets.status = 'draft'`, `submitted_at = null`, `submitted_by = null`.
   - Go back to the job page. It shows "Needs submission", and the ticket can be edited.
5. **Offline.**
   - Turn off the Mac's Wi-Fi (or block the Supabase port), then close and open the app.
   - The jobs still show, with the "No signal. Showing info saved at ..." note.
   - Tap a step. It queues, and sends when the network is back.
6. **Clean up.** Delete any pending rows in `notification_deliveries` made during testing, so no texts are sent.

## Out of scope (later)

- Supabase Realtime, so dispatch changes appear on the phone without any refresh. Do this as a separate task after Midcoast is live.
