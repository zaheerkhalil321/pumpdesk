import { z } from 'zod';

/** The server refuses longer ones, and with them the whole draft. */
export const MAX_COMMENTS = 5000;
export const MAX_SIGNER_NAME = 120;

export const workTicketDraftSchema = z.object({
  jobId: z.string(),
  arrivedOnSiteAt: z.string().nullable(),
  startedPourAt: z.string().nullable(),
  finishedPourAt: z.string().nullable(),
  departedSiteAt: z.string().nullable(),
  yardsPumped: z
    .number()
    .min(0, 'Yards must be at least 0')
    .max(10000, 'Yards cannot exceed 10,000')
    .nullable(),
  hose3inFt: z
    .number()
    .min(0, 'Hose must be at least 0')
    .max(2000, 'Hose cannot exceed 2000 ft')
    .nullable(),
  hose4inFt: z
    .number()
    .min(0, 'Hose must be at least 0')
    .max(2000, 'Hose cannot exceed 2000 ft')
    .nullable(),
  extras: z.array(z.string()),
  comments: z.string().max(MAX_COMMENTS, `Comments cannot exceed ${MAX_COMMENTS} characters`),
  paymentMethod: z.enum(['none', 'cash', 'check']).default('none'),
  paymentAmount: z
    .number()
    .min(0, 'Amount must be at least 0')
    .max(100000, 'Amount cannot exceed 100000')
    .nullable()
    .default(null),
  checkNumber: z.string().max(40, 'Check number cannot exceed 40 characters').nullable().default(null),
  checkPhotoUri: z.string().nullable().default(null),
  checkPhotoPath: z.string().nullable().default(null),
  signerName: z.string().nullable(),
  signaturePng: z.string().nullable(),
  signaturePath: z.string().nullable().default(null),
  signedAt: z.string().nullable(),
  updatedAt: z.string(),
});

export const workTicketSubmitSchema = workTicketDraftSchema.superRefine((data, ctx) => {
  if (!data.startedPourAt) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Started pour time is required to submit.',
      path: ['startedPourAt'],
    });
  }

  if (!data.finishedPourAt) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Finished pour time is required to submit.',
      path: ['finishedPourAt'],
    });
  }

  if (data.startedPourAt && data.finishedPourAt) {
    const started = new Date(data.startedPourAt);
    const finished = new Date(data.finishedPourAt);
    if (finished <= started) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Finished pour must be after Started pour.',
        path: ['finishedPourAt'],
      });
    }
  }

  if (data.yardsPumped === null || data.yardsPumped === undefined) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Yards pumped is required to submit.',
      path: ['yardsPumped'],
    });
  }

  // Cash has no photo, so the amount is dispatch's only record of the money: required for cash and check.
  if (
    (data.paymentMethod === 'cash' || data.paymentMethod === 'check') &&
    (data.paymentAmount === null || data.paymentAmount === undefined || data.paymentAmount <= 0)
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Enter the amount collected.',
      path: ['paymentAmount'],
    });
  }

  if (data.paymentMethod === 'check' && !data.checkPhotoUri && !data.checkPhotoPath) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Take a photo of the check before sending the ticket.',
      path: ['checkPhotoUri'],
    });
  }
});

/** What the operator sees when a customer who signs tickets has not signed this one. */
export const SIGNATURE_REQUIRED_MESSAGE = "Get the customer's signature before sending the ticket.";

/**
 * The submit rules for one job. When the customer signs work tickets (the job's askForSignature), the
 * ticket also needs a signature and the signer's name, as the server checks on submit.
 */
export function submitSchemaFor(askForSignature: boolean) {
  return workTicketSubmitSchema.superRefine((data, ctx) => {
    if (askForSignature && !((data.signaturePng || data.signaturePath) && data.signerName)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: SIGNATURE_REQUIRED_MESSAGE,
        path: ['signaturePng'],
      });
    }
  });
}

export type WorkTicketFormData = z.infer<typeof workTicketDraftSchema>;
