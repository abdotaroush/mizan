import { StyleSheet, View } from "react-native";
import { useTheme } from "@/core/theme/ThemeProvider";
import { spacing } from "@/core/theme/tokens";
import { AppText } from "./AppText";
import { Button } from "./Button";

interface Props {
  icon?: React.ReactNode;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ icon, title, message, actionLabel, onAction }: Props) {
  const { colors } = useTheme();
  return (
    <View style={styles.container}>
      {icon ? <View style={[styles.iconWrap, { backgroundColor: colors.primarySoft }]}>{icon}</View> : null}
      <AppText variant="h3" align="center">
        {title}
      </AppText>
      {message ? (
        <AppText variant="bodySm" color="textSecondary" align="center" style={styles.message}>
          {message}
        </AppText>
      ) : null}
      {actionLabel && onAction ? (
        <Button label={actionLabel} onPress={onAction} style={styles.btn} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: "center", paddingVertical: spacing.huge, paddingHorizontal: spacing.xl, gap: spacing.sm },
  iconWrap: { width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center", marginBottom: spacing.sm },
  message: { maxWidth: 300 },
  btn: { marginTop: spacing.md, minWidth: 180 },
});
