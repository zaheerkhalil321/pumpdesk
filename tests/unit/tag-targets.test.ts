import { describe, expect, it } from 'vitest';

import { tagChipClass, tagColorStyle, toTagColor } from '@/features/tags/colors';
import { tagFormSchema } from '@/features/tags/schemas';
import { describeTagTargets } from '@/features/tags/types';

describe('describeTagTargets', () => {
  it('writes the places a tag is used in a fixed order', () => {
    expect(describeTagTargets(['contact', 'job', 'customer'])).toBe('Orders, customers & contacts');
    expect(describeTagTargets(['customer', 'job'])).toBe('Orders & customers');
    expect(describeTagTargets(['job'])).toBe('Orders');
    expect(describeTagTargets([])).toBe('');
  });
});

describe('tagFormSchema', () => {
  const valid = { name: ' Rush ', color: 'red', appliesTo: ['job', 'job'], isActive: true };

  it('trims the name and drops repeated places', () => {
    expect(tagFormSchema.parse(valid)).toEqual({ name: 'Rush', color: 'red', appliesTo: ['job'], isActive: true });
  });

  it('needs at least one place and a known color', () => {
    expect(tagFormSchema.safeParse({ ...valid, appliesTo: [] }).success).toBe(false);
    expect(tagFormSchema.safeParse({ ...valid, color: 'pink' }).success).toBe(false);
  });

  it('takes any custom color as lowercase #rrggbb', () => {
    expect(tagFormSchema.parse({ ...valid, color: '#0F766E' }).color).toBe('#0f766e');
    expect(tagFormSchema.safeParse({ ...valid, color: '#0f766' }).success).toBe(false);
    expect(tagFormSchema.safeParse({ ...valid, color: 'red; background: url(x)' }).success).toBe(false);
  });
});

describe('toTagColor', () => {
  it('keeps palette and custom colors, and falls back to gray for anything else', () => {
    expect(toTagColor('violet')).toBe('violet');
    expect(toTagColor('#AB12CD')).toBe('#ab12cd');
    expect(toTagColor('#abc')).toBe('slate');
    expect(toTagColor('neon')).toBe('slate');
  });
});

describe('tag chip styling', () => {
  it('sets a style only for a custom color, and only the --tag-color variable', () => {
    expect(tagColorStyle('teal')).toBeUndefined();
    expect(tagColorStyle('#ab12cd')).toEqual({ '--tag-color': '#ab12cd' });
    expect(tagChipClass('teal')).toContain('bg-teal-100');
    expect(tagChipClass('#ab12cd')).toContain('var(--tag-color)');
  });
});
