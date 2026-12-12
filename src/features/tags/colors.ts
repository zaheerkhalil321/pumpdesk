import type { CSSProperties } from 'react';

/** The 10 ready-made tag colors. A tag can also have any custom color, stored as lowercase #rrggbb (migration 0040). */
export const TAG_COLORS = ['slate', 'red', 'orange', 'amber', 'green', 'teal', 'sky', 'blue', 'violet', 'fuchsia'] as const;

export type PaletteColor = (typeof TAG_COLORS)[number];
export type CustomColor = `#${string}`;
export type TagColor = PaletteColor | CustomColor;

const CUSTOM_COLOR = /^#[0-9a-f]{6}$/;

/** The color the Custom picker opens on when the tag has no custom color yet. */
export const DEFAULT_CUSTOM_COLOR: CustomColor = '#0f766e';

export const TAG_COLOR_LABEL: Record<PaletteColor, string> = {
  slate: 'Gray',
  red: 'Red',
  orange: 'Orange',
  amber: 'Yellow',
  green: 'Green',
  teal: 'Teal',
  sky: 'Sky',
  blue: 'Blue',
  violet: 'Purple',
  fuchsia: 'Pink',
};

/** The tag chip: soft background, dark text, matching border. Written out in full so Tailwind keeps every class. */
const PALETTE_CHIP_CLASS: Record<PaletteColor, string> = {
  slate: 'bg-slate-100 text-slate-800 border-slate-300',
  red: 'bg-red-100 text-red-900 border-red-300',
  orange: 'bg-orange-100 text-orange-900 border-orange-300',
  amber: 'bg-amber-100 text-amber-900 border-amber-300',
  green: 'bg-green-100 text-green-900 border-green-300',
  teal: 'bg-teal-100 text-teal-900 border-teal-300',
  sky: 'bg-sky-100 text-sky-900 border-sky-300',
  blue: 'bg-blue-100 text-blue-900 border-blue-300',
  violet: 'bg-violet-100 text-violet-900 border-violet-300',
  fuchsia: 'bg-fuchsia-100 text-fuchsia-900 border-fuchsia-300',
};

/**
 * A custom color gets the same soft look as the palette: the color mixed with white for the background and border,
 * and with black for the text, so any pick stays readable. The color itself comes in through --tag-color.
 */
const CUSTOM_CHIP_CLASS =
  'bg-[color:color-mix(in_srgb,var(--tag-color)_16%,white)] text-[color:color-mix(in_srgb,var(--tag-color)_62%,black)] border-[color:color-mix(in_srgb,var(--tag-color)_45%,white)]';

/** The round swatch in the color picker. */
export const TAG_SWATCH_CLASS: Record<PaletteColor, string> = {
  slate: 'bg-slate-500',
  red: 'bg-red-500',
  orange: 'bg-orange-500',
  amber: 'bg-amber-400',
  green: 'bg-green-500',
  teal: 'bg-teal-500',
  sky: 'bg-sky-500',
  blue: 'bg-blue-500',
  violet: 'bg-violet-500',
  fuchsia: 'bg-fuchsia-500',
};

export function isPaletteColor(value: string): value is PaletteColor {
  return (TAG_COLORS as readonly string[]).includes(value);
}

export function isCustomColor(value: string): value is CustomColor {
  return CUSTOM_COLOR.test(value);
}

/** Reads a stored color; anything unknown shows as gray. */
export function toTagColor(value: string): TagColor {
  const color = value.trim().toLowerCase();
  return isPaletteColor(color) || isCustomColor(color) ? color : 'slate';
}

export function tagChipClass(color: TagColor): string {
  return isPaletteColor(color) ? PALETTE_CHIP_CLASS[color] : CUSTOM_CHIP_CLASS;
}

/**
 * The one place a tag sets a style: the custom color is picked at run time, so Tailwind cannot know it ahead.
 * Only the --tag-color variable is set; the classes above do the styling. Palette colors set nothing.
 */
export function tagColorStyle(color: TagColor): CSSProperties | undefined {
  return isCustomColor(color) ? ({ '--tag-color': color } as CSSProperties) : undefined;
}
