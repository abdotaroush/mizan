import { useWindowDimensions } from "react-native";

export function useResponsive() {
  const { width, height } = useWindowDimensions();
  const isSmall = width < 360;
  const isCompact = width < 400;
  const isTablet = width >= 768;
  const contentMaxWidth = isTablet ? 720 : undefined;
  const gridColumns = width < 340 ? 3 : width < 520 ? 4 : width < 768 ? 5 : 6;
  return { width, height, isSmall, isCompact, isTablet, contentMaxWidth, gridColumns };
}
