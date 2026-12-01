import { Pressable, StyleSheet, View } from "react-native";
import { ChevronLeft } from "lucide-react-native";
import { useTheme } from "@/core/theme/ThemeProvider";
import { layout, spacing } from "@/core/theme/tokens";
import { AppText } from "./AppText";

interface Props {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function SectionHeader({ title, actionLabel, onAction }: Props) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <AppText variant="h3">{title}</AppText>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} style={styles.action} hitSlop={8}>
          <AppText variant="label" style={{ color: colors.primary }}>
            {actionLabel}
          </AppText>
          <ChevronLeft size={16} color={colors.primary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.md,
  },
  action: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    minHeight: layout.minTouch,
    paddingHorizontal: spacing.xs,
  },
});
