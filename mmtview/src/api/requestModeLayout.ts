/** Approx. width of three 24px mode icon buttons + gaps. */
export const EXPANDED_REQUEST_MODE_WIDTH = 88;
/** Sandbox selected: icon + title, plus the other two mode icons. */
export const EXPANDED_SANDBOX_REQUEST_MODE_WIDTH = 150;
/**
 * Extra width of the expanded control vs the compact trigger (~24px).
 * Compact only when that extra would leave the tab strip nearly crushed.
 */
export const MODE_EXPAND_EXTRA_WIDTH = 64;
/** Absolute floor — below this the whole request header is too tight. */
export const MIN_ROW_WIDTH_FOR_EXPANDED_MODES = 320;

/**
 * Prefer showing all three mode icons. Compact only when the tabs row is
 * very narrow or the expand cost would leave almost no room for tabs.
 */
export function shouldUseCompactRequestModes(
  rowWidth: number,
  reservedRightWidth: number,
  expandedWidth = EXPANDED_REQUEST_MODE_WIDTH,
): boolean {
  if (rowWidth < MIN_ROW_WIDTH_FOR_EXPANDED_MODES) {
    return true;
  }
  // Room left for tabs if we take the expanded mode control.
  const tabsIfExpanded = rowWidth - reservedRightWidth - expandedWidth;
  return tabsIfExpanded < MODE_EXPAND_EXTRA_WIDTH;
}
