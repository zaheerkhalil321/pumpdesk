import { z } from 'zod';

import { COORDS_PAIR_MESSAGE, coordsFields, coordsPairRule } from '@/features/places/coords';
import { toE164 } from '@/lib/phone';

/** Shared by the forms and the Server Actions. Only editable fields are listed. */

const uuid = z.string().uuid();

const phone = z
  .string()
  .trim()
  .transform((value, ctx) => {
    if (!value) return null;
    const e164 = toE164(value);
    if (!e164) {
      ctx.addIssue({ code: 'custom', message: 'Enter a valid US phone number' });
      return z.NEVER;
    }
    return e164;
  });

const email = z
  .string()
  .trim()
  .refine((value) => value === '' || z.email().safeParse(value).success, 'Enter a valid email address')
  .transform((value) => (value === '' ? null : value.toLowerCase()));

function text(max: number) {
  return z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters`)
    .transform((value) => (value === '' ? null : value));
}

const requiredText = (label: string, max = 120) =>
  z.string().trim().min(1, `${label} is required`).max(max, `Keep this under ${max} characters`);

const timezone = z
  .string()
  .trim()
  .refine(
    (value) => value === '' || Intl.supportedValuesOf('timeZone').includes(value),
    'Pick a valid time zone',
  )
  .transform((value) => (value === '' ? null : value));

const contactRoles = z.array(z.string().trim().min(1).max(40)).max(8);

export const customerStatusSchema = z.enum(['active', 'inactive']);

/** More email addresses for a customer, after the main one. Blank rows are dropped by the form. */
const extraEmails = z
  .array(
    z
      .string()
      .trim()
      .refine((value) => z.email().safeParse(value).success, 'Enter a valid email address')
      .transform((value) => value.toLowerCase()),
  )
  .max(9, 'No more than 10 email addresses');

const coordsPair = { message: COORDS_PAIR_MESSAGE, path: ['latitude'] };

/** The customer's address, and a billing address when it is somewhere else. */
const addressFields = {
  addressLine1: text(160).optional(),
  city: text(80).optional(),
  state: text(40).optional(),
  postalCode: text(12).optional(),
  billingSameAsAddress: z.boolean().default(true),
  billingAddressLine1: text(160).optional(),
  billingCity: text(80).optional(),
  billingState: text(40).optional(),
  billingPostalCode: text(12).optional(),
  ...coordsFields,
};

export const createCustomerSchema = z.object({
  businessName: requiredText('Company name'),
  contactName: text(120).optional(),
  phone: phone.optional(),
  email: email.optional(),
  extraEmails: extraEmails.default([]),
  ...addressFields,
  status: customerStatusSchema.default('active'),
  requireSignature: z.boolean().default(false),
}).refine(coordsPairRule, coordsPair);

export const updateCustomerSchema = z.object({
  id: uuid,
  version: z.number().int().positive(),
  businessName: requiredText('Company name'),
  phone: phone,
  email: email,
  extraEmails: extraEmails.default([]),
  ...addressFields,
  status: customerStatusSchema,
  requireSignature: z.boolean(),
}).refine(coordsPairRule, coordsPair);

/** The signature switch on a customer's page: saves on its own, without the rest of the form. */
export const setCustomerSignatureSchema = z.object({ id: uuid, requireSignature: z.boolean() });

/** Delete customer: owners and admins, only when the customer has no orders. */
export const deleteCustomerSchema = z.object({ id: uuid });

export const createContactSchema = z.object({
  firstName: requiredText('First name', 60),
  lastName: requiredText('Last name', 60),
  jobTitle: text(80).optional(),
  email: email.optional(),
  phone: phone.optional(),
  phoneType: z.enum(['Mobile', 'Office']).default('Mobile'),
  customerId: uuid.optional(),
  roles: contactRoles.default([]),
});

export const updateContactSchema = z.object({
  id: uuid,
  firstName: requiredText('First name', 60),
  lastName: requiredText('Last name', 60),
  jobTitle: text(80),
  email: email,
  phone: phone,
  phoneType: z.enum(['Mobile', 'Office']),
  isActive: z.boolean(),
});

export const linkContactSchema = z.object({
  contactId: uuid,
  customerId: uuid,
  roles: contactRoles,
});

export const findContactsByPhoneSchema = z.object({ phone: phone });

export const unlinkContactSchema = z.object({ linkId: uuid });

export const deleteContactSchema = z.object({ id: uuid });

export const updateContactLinkSchema = z.object({
  linkId: uuid,
  roles: contactRoles.optional(),
  isPrimary: z.boolean().optional(),
  receivesJobConfirmations: z.boolean().optional(),
  receivesInvoices: z.boolean().optional(),
});

const jobSiteFields = {
  name: text(120),
  addressLine1: text(160),
  city: requiredText('City', 80),
  state: requiredText('State', 40),
  postalCode: text(12),
  timezone: timezone,
  /** The address's map point from Google. Left out means "not given": see updateJobSite. */
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
};


export const createJobSiteSchema = z.object({ customerId: uuid, ...jobSiteFields }).refine(coordsPairRule, coordsPair);

export const updateJobSiteSchema = z.object({ id: uuid, ...jobSiteFields }).refine(coordsPairRule, coordsPair);

export const deleteJobSiteSchema = z.object({ id: uuid });
