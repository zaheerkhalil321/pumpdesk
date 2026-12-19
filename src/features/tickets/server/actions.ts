'use server';

import { z } from 'zod';

import { authedAction } from '@/server/action';
import { NotFoundError } from '@/server/errors';

/** Signed links to a signature last this long, in seconds. */
const SIGNATURE_LINK_SECONDS = 300;
/** Signed links to a check photo last 10 minutes, in seconds. */
const CHECK_PHOTO_LINK_SECONDS = 600;

/**
 * A short-lived link to the customer's signature on a ticket. Signatures sit in a private bucket;
 * office roles may read their own company's files (storage policy `signatures_office_read`).
 */
export const getTicketSignatureUrl = authedAction({
  schema: z.object({ ticketId: z.string().uuid() }),
  roles: ['owner', 'admin', 'dispatcher', 'office', 'accountant', 'read_only'],
  run: async ({ input, supabase }) => {
    const { data: ticket, error } = await supabase
      .from('work_tickets')
      .select('signature_path')
      .eq('id', input.ticketId)
      .maybeSingle();
    if (error) throw error;
    if (!ticket?.signature_path) throw new NotFoundError();

    const { data, error: linkError } = await supabase.storage
      .from('signatures')
      .createSignedUrl(ticket.signature_path, SIGNATURE_LINK_SECONDS);
    if (linkError) throw linkError;
    return { url: data.signedUrl };
  },
});

/**
 * A short-lived link (10 minutes) to the check photo on a ticket. Check photos sit in a private bucket;
 * office roles may read their own company's files (storage policy `check_photos_office_read`).
 */
export const getTicketCheckPhotoUrl = authedAction({
  schema: z.object({ ticketId: z.string().uuid() }),
  roles: ['owner', 'admin', 'dispatcher', 'office', 'accountant', 'read_only'],
  run: async ({ input, supabase }) => {
    const { data: ticket, error } = await supabase
      .from('work_tickets')
      .select('check_photo_path')
      .eq('id', input.ticketId)
      .maybeSingle();
    if (error) throw error;
    if (!ticket?.check_photo_path) throw new NotFoundError();

    const { data, error: linkError } = await supabase.storage
      .from('check-photos')
      .createSignedUrl(ticket.check_photo_path, CHECK_PHOTO_LINK_SECONDS);
    if (linkError) throw linkError;
    return { url: data.signedUrl };
  },
});
