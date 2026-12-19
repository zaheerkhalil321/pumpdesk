import 'server-only';

import { createClient } from '@/server/supabase';
import { requireSession } from '@/server/session';

export interface OrderConfirmationStatus {
  /** When the newest link was made (when the request text went out). */
  sentAt: string | null;
  answeredAt: string | null;
  answer: 'confirmed' | 'inspection' | null;
}

/** The latest confirmation link or queued/sent request for an order. Read through RLS (office staff). */
export async function getOrderConfirmation(jobId: string): Promise<OrderConfirmationStatus> {
  await requireSession();
  const supabase = await createClient();
  const [linkRes, deliveryRes] = await Promise.all([
    supabase
      .from('job_confirmation_links')
      .select('created_at, responded_at, response')
      .eq('job_id', jobId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('notification_deliveries')
      .select('created_at')
      .eq('job_id', jobId)
      .eq('event', 'confirmation_request')
      .in('status', ['pending', 'sending', 'sent'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (linkRes.error) throw linkRes.error;
  if (deliveryRes.error) throw deliveryRes.error;
  const link = linkRes.data;
  const delivery = deliveryRes.data;
  return {
    sentAt: link?.created_at ?? delivery?.created_at ?? null,
    answeredAt: link?.responded_at ?? null,
    answer: link?.response === 'confirmed' || link?.response === 'inspection' ? link.response : null,
  };
}
