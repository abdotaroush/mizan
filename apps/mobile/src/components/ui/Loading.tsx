import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useTheme } from "@/core/theme/ThemeProvider";
import { spacing } from "@/core/theme/tokens";
import { AppText } from "./AppText";

export function Loading({ label }: { label?: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.container}>
      <ActivityIndicator color={colors.primary} />
      {label ? (
        <AppText variant="bodySm" color="textSecondary" style={{ marginTop: spacing.sm }}>
          {label}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.xxl, alignItems: "center", justifyContent: "center" },
});
