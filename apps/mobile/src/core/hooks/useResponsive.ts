import { useWindowDimensions } from "react-native";
import { layout, spacing } from "@/core/theme/tokens";

export function useResponsive() {
  const { width, height } = useWindowDimensions();
  const isSmall = width < 360;
  const isCompact = width < 400;
  const isTablet = width >= layout.tabletBreakpoint;
  const contentMaxWidth = isTablet ? layout.maxContentWidth : undefined;
  /** Width the content is actually laid out in after the tablet cap. */
  const contentWidth = Math.min(width, layout.maxContentWidth);
  const gridColumns = width < 340 ? 3 : width < 520 ? 4 : width < 768 ? 5 : 6;

  /**
   * Usable tile width for a wrapped grid. `horizontalPadding` is the total
   * padding *inside* the grid container (screen + card). Computed from the
   * capped content width so tiles never overflow a card on tablets.
   */
  const gridTileWidth = (horizontalPadding = 0, columns = gridColumns, gap = spacing.sm) =>
    Math.floor((contentWidth - horizontalPadding - gap * (columns - 1)) / columns);

  return {
    width,
    height,
    isSmall,
    isCompact,
    isTablet,
    contentMaxWidth,
    contentWidth,
    gridColumns,
    gridTileWidth,
  };
}
