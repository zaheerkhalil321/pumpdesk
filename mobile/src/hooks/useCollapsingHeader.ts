import { useState } from 'react';
import { useSharedValue } from 'react-native-reanimated';

/**
 * Joins a NavyHeader and the Screen under it so the header folds down to one line as the page scrolls.
 * Spread `header` on the NavyHeader and `screen` on the Screen.
 */
export function useCollapsingHeader() {
  const scrollY = useSharedValue(0);
  // The header sits over the page; the page starts below the header's full height.
  const [heights, setHeights] = useState({ open: 0, folded: 0 });
  const onFullHeight = (open: number, folded: number) =>
    setHeights((prev) => (prev.open === open && prev.folded === folded ? prev : { open, folded }));

  return {
    header: { scrollY, onFullHeight },
    screen: { scrollY, contentInsetTop: heights.open },
    /** Height of the folded header: what covers the top of the page once it has scrolled. */
    foldedHeight: heights.folded,
  };
}
