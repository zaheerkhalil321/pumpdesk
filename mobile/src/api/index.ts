import { supabaseApi } from './supabase-api';
import { OperatorApi } from './operator-api';

export * from './types';
export * from './operator-api';
export * from './outbox';

/** The app always talks to the real backend. There is no on-phone demo data. */
export const api: OperatorApi = supabaseApi;
