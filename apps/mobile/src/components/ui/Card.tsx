import { StyleSheet, View, type ViewProps, type ViewStyle } from "react-native";
import { useTheme } from "@/core/theme/ThemeProvider";
import { radius, spacing } from "@/core/theme/tokens";

interface Props extends ViewProps {
  padded?: boolean;
  muted?: boolean;
  style?: ViewStyle | ViewStyle[];
}

export function Card({ padded = true, muted = false, style, ...props }: Props) {
  const { colors } = useTheme();
  return (
    <View
      {...props}
      style={[
        styles.card,
        {
          backgroundColor: muted ? colors.surfaceMuted : colors.surface,
          borderColor: colors.border,
        },
        padded && styles.padded,
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    overflow: "hidden",
  },
  padded: {
    padding: spacing.lg,
  },
});
