import { TextStyle } from 'react-native';

export const fontFamilies = {
  regular: 'Figtree_400Regular',
  medium: 'Figtree_500Medium',
  semibold: 'Figtree_600SemiBold',
  bold: 'Figtree_700Bold',
  extrabold: 'Figtree_800ExtraBold',
} as const;

export type TypographyVariant =
  | 'brand'
  | 'display'
  | 'title'
  | 'headline'
  | 'value'
  | 'body'
  | 'bodyStrong'
  | 'small'
  | 'caption'
  | 'overline'
  | 'button'
  | 'header';

/** Large on purpose: operators read this in a truck, in sun, with gloves (Jessie's Figma scale). */
export const typography: Record<TypographyVariant, TextStyle> = {
  brand: {
    fontFamily: fontFamilies.extrabold,
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.5,
  },
  display: {
    fontFamily: fontFamilies.extrabold,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.5,
  },
  title: {
    fontFamily: fontFamilies.bold,
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.3,
  },
  headline: {
    fontFamily: fontFamilies.semibold,
    fontSize: 20,
    lineHeight: 26,
  },
  value: {
    fontFamily: fontFamilies.bold,
    fontSize: 23,
    lineHeight: 29,
    fontVariant: ['tabular-nums'],
  },
  body: {
    fontFamily: fontFamilies.regular,
    fontSize: 17,
    lineHeight: 24,
  },
  bodyStrong: {
    fontFamily: fontFamilies.semibold,
    fontSize: 17,
    lineHeight: 24,
  },
  small: {
    fontFamily: fontFamilies.regular,
    fontSize: 15,
    lineHeight: 21,
  },
  caption: {
    fontFamily: fontFamilies.medium,
    fontSize: 13,
    lineHeight: 18,
  },
  overline: {
    fontFamily: fontFamilies.bold,
    fontSize: 13.5,
    lineHeight: 18,
    letterSpacing: 0.2,
  },
  button: {
    fontFamily: fontFamilies.bold,
    fontSize: 18,
    lineHeight: 24,
  },
  header: {
    fontFamily: fontFamilies.semibold,
    fontSize: 18,
    lineHeight: 24,
  },
};
