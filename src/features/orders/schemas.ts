import { z } from 'zod';

import { MAX_COUNT_QUANTITY, MAX_LENGTH_QUANTITY } from '@/features/orders/extra-items';
import { JOB_SEARCH_MAX, JOB_SEARCH_MIN } from '@/features/orders/job-search';
import { optionalCoordsFields } from '@/features/places/coords';
import { isIsoDay } from '@/lib/date';

/** Shared by the order forms and the Server Actions. Times are what the forms show, e.g. "7:30 AM". */

const uuid = z.string().uuid();

const clock = z
  .string()
  .trim()
  .regex(/^(0?[1-9]|1[0-2]):[0-5]\d\s?(AM|PM)$/i, 'Use a time like 7:30 AM');

const isoDate = z.string().refine(isIsoDay, 'Pick a date');

/** Optional text: empty becomes null, so an update can clear it. */
function text(max: number) {
  return z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters`)
    .transform((value) => (value === '' ? null : value));
}

const minutes = (label: string) =>
  z
    .number({ error: `${label} must be a number` })
    .int(`${label} must be whole minutes`)
    .min(0, `${label} can't be negative`)
    .max(1440, `${label} can't be more than 24 hours`);

const orderFields = {
  customerId: uuid,
  jobSiteId: uuid.nullable().optional(),
  siteLabel: z.string().trim().min(2, 'Town or site address is required').max(200, 'Keep this under 200 characters'),
  /** Google's map point for the typed address. Left out when the address was typed by hand or is a saved site. */
  ...optionalCoordsFields,
  jobName: text(120).optional(),
  pourType: text(60).optional(),
  supplierName: text(120).optional(),
  date: isoDate,
  pourTime: clock,
  arriveBy: clock,
  estimatedFinish: clock,
  prepMinutes: minutes('Prep time').optional(),
  pumpMinutes: minutes('Pumping time').optional(),
  cleanupMinutes: minutes('Cleanup time').optional(),
  travelMinutes: minutes('Travel time').optional(),
  /** The crew drives straight from the previous job on this pump. Off means from the shop. */
  linkedToPrevious: z.boolean().optional(),
  /** Optional. Left out or 0 means no volume was given, and the pour defaults to 1 hour. */
  estimatedYards: z
    .number({ error: 'Volume must be a number' })
    .min(0, 'Volume must be between 1 and 10,000')
    .max(10000, 'Volume must be between 1 and 10,000')
    .refine((v) => v === 0 || v >= 1, 'Volume must be between 1 and 10,000')
    .optional(),
  minPumpSize: text(40).optional(),
  linesOnSite: z.boolean().optional(),
  purchaseOrder: text(80).optional(),
  collectOnDelivery: z.boolean().optional(),
  customerNotes: text(2000).optional(),
  siteInstructions: text(2000).optional(),
  internalNote: text(2000).optional(),
  billingService: text(120).optional(),
  maxPumpSize: text(40).optional(),
  /** Only for a Pipe Fill pour. Empty clears it. */
  pipeFittingSize: text(60).optional(),
  /** Which side the boom unfolds on. Empty clears it. */
  unfoldSide: z.enum(['passenger', 'driver', '']).optional(),
  extraItems: z
    .array(
      z
        .object({
          /** The inventory item picked, or null for free text. Left out on orders saved before the inventory list. */
          itemId: uuid.nullable().optional(),
          name: z.string().trim().min(1, 'Pick an item').max(120, 'Keep this under 120 characters'),
          quantity: z.number({ error: 'Quantity must be a number' }),
          unit: z.enum(['ft', 'm', 'count']).default('count'),
        })
        .superRefine((item, ctx) => {
          if (item.unit === 'count') {
            if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > MAX_COUNT_QUANTITY) {
              ctx.addIssue({ code: 'custom', path: ['quantity'], message: `Quantity must be a whole number from 1 to ${MAX_COUNT_QUANTITY}` });
            }
          } else if (item.quantity <= 0 || item.quantity > MAX_LENGTH_QUANTITY) {
            ctx.addIssue({ code: 'custom', path: ['quantity'], message: `Length must be more than 0 and at most ${MAX_LENGTH_QUANTITY}` });
          }
        }),
    )
    .max(20, 'No more than 20 items')
    .optional(),
  bookingStatus: z.enum(['pending', 'inspection_pending', 'confirmed', 'turned_in', 'reviewed']).optional(),
  contactId: uuid.nullable().optional(),
  /** The branch the order is for. Left out on a new order: its truck's default branch. */
  branchId: uuid.nullable().optional(),
  equipmentId: uuid.nullable().optional(),
  employeeId: uuid.nullable().optional(),
  secondEmployeeId: uuid.nullable().optional(),
};

export const bookOrderSchema = z.object(orderFields);

/**
 * Any field can be left out and stays as it was. A field sent as null or empty is cleared.
 * To move an order, send `date` and `pourTime` (plus `durationMinutes` to keep its length).
 */
export const updateOrderSchema = bookOrderSchema.partial().extend({
  id: uuid,
  version: z.number().int().positive(),
  durationMinutes: z.number().int().min(15).max(2880).optional(),
  dispatch: z.boolean().optional(),
});

/** Delete order: owners and admins. The order is hidden everywhere; the row stays. */
/** The order whose live work to look up before it is deleted. */
export const orderWorkSchema = z.object({ id: z.string().uuid() });

export const deleteOrderSchema = z.object({
  id: uuid,
  version: z.number().int().positive(),
});

export const cancelOrderSchema = z.object({
  id: uuid,
  version: z.number().int().positive(),
  reason: text(300).optional(),
});

export type BookOrderInput = z.input<typeof bookOrderSchema>;
export type UpdateOrderInput = z.input<typeof updateOrderSchema>;

/** A date range for the schedule calendar's day counts, at most about two months long. */
export const dayCountsSchema = z
  .object({ from: isoDate, to: isoDate, branchId: uuid.optional() })
  .refine((r) => r.from <= r.to, { message: 'The range ends before it starts' })
  .refine((r) => (Date.parse(r.to) - Date.parse(r.from)) / 86_400_000 <= 62, { message: 'Pick a shorter range' });

/** One day, for the order form's overlap check. */
export const dayBlocksSchema = z.object({ date: isoDate });

/** Where a pump comes from and goes to, to work out the drive time into a new job. */
export const driveTimeSchema = z.object({
  date: isoDate,
  pumpId: uuid,
  /** Hours from midnight where the job's block starts (prep before the pour). */
  startHour: z.number().min(0).max(48),
  destination: z.string().trim().min(5).max(200),
  /** An order being edited is not its own previous job. */
  ignoreId: uuid.optional(),
  /** Linked to the previous job: drive from it. Otherwise from the shop. */
  linked: z.boolean().optional(),
  /** The operator on the order. Their home yard is where the drive starts when the job is not linked. */
  operatorId: uuid.optional(),
});

/** What the schedule's search looks for, on every day. */
export const jobSearchSchema = z.object({ query: z.string().trim().min(JOB_SEARCH_MIN).max(JOB_SEARCH_MAX) });

/** One operator, to list the jobs they are on. */
export const operatorJobsSchema = z.object({ id: uuid });
