import 'server-only';

import { createClient } from '@/server/supabase';
import { requireSession } from '@/server/session';

export interface OrderConfirmationStatus {
  /** When the newest link was made (when the request text went out). */
  sentAt: string | null;
  answeredAt: string | null;
  answer: 'confirmed' | 'inspection' | null;
}

/** The latest confirmation link for an order, for the order page. Read through RLS (office staff). */
export async function getOrderConfirmation(jobId: string): Promise<OrderConfirmationStatus> {
  await requireSession();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('job_confirmation_links')
    .select('created_at, responded_at, response')
    .eq('job_id', jobId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return {
    sentAt: data?.created_at ?? null,
    answeredAt: data?.responded_at ?? null,
    answer: data?.response === 'confirmed' || data?.response === 'inspection' ? data.response : null,
  };
}
