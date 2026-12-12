import type { TagColor } from '@/features/tags/colors';

/** Where a tag can be used. The database stores 'job' for orders. */
export const TAG_TARGETS = ['job', 'customer', 'contact'] as const;
export type TagTarget = (typeof TAG_TARGETS)[number];

export const TAG_TARGET_LABEL: Record<TagTarget, string> = {
  job: 'Orders',
  customer: 'Customers',
  contact: 'Contacts',
};

export interface Tag {
  id: string;
  name: string;
  color: TagColor;
  appliesTo: TagTarget[];
  isActive: boolean;
}

/** "Orders, customers & contacts" for the list. */
export function describeTagTargets(targets: readonly TagTarget[]): string {
  const words = TAG_TARGETS.filter((t) => targets.includes(t)).map((t, i) =>
    i === 0 ? TAG_TARGET_LABEL[t] : TAG_TARGET_LABEL[t].toLowerCase(),
  );
  if (words.length <= 1) return words[0] ?? '';
  return `${words.slice(0, -1).join(', ')} & ${words[words.length - 1]}`;
}
