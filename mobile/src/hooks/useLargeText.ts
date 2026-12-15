import { useWindowDimensions } from 'react-native';

/** From this system text size up, side-by-side buttons stack so labels keep their full width. */
export const LARGE_TEXT_FONT_SCALE = 1.3;

export function useLargeText(): boolean {
  const { fontScale } = useWindowDimensions();
  return fontScale >= LARGE_TEXT_FONT_SCALE;
}
