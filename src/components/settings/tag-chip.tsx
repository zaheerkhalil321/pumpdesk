import { tagChipClass, tagColorStyle, type TagColor } from '@/features/tags/colors';
import { cn } from '@/lib/utils';

/** A tag as it shows everywhere: a soft colored pill with the tag's name. */
export function TagChip({ name, color, className }: { name: string; color: TagColor; className?: string }) {
  return (
    <span
      className={cn('inline-block px-3 py-1 rounded-full text-xs font-semibold border shadow-2xs', tagChipClass(color), className)}
      style={tagColorStyle(color)}
    >
      {name}
    </span>
  );
}
