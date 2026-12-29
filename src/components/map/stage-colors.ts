import type { StageTone } from '@/components/schedule/live-status';

/** The schedule's stage colours, for the truck drawing and the dot beside its name. */
export const STAGE_TEXT: Record<StageTone, string> = {
  at_shop: 'text-indigo-600',
  en_route: 'text-sky-600',
  on_site: 'text-violet-600',
  pumping: 'text-emerald-600',
  returning: 'text-orange-600',
  late: 'text-rose-600',
  done: 'text-slate-500',
};
