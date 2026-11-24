import { StyleSheet, View } from "react-native";
import { AlertCircle } from "lucide-react-native";
import { useTheme } from "@/core/theme/ThemeProvider";
import { spacing } from "@/core/theme/tokens";
import { t } from "@/core/i18n/strings";
import { AppText } from "./AppText";
import { Button } from "./Button";

interface Props {
  title?: string;
  message?: string;
  onRetry?: () => void;
}

export function ErrorState({ title = t.common.error, message, onRetry }: Props) {
  const { colors } = useTheme();
  return (
    <View style={styles.container}>
      <View style={[styles.iconWrap, { backgroundColor: colors.expenseSoft }]}>
        <AlertCircle color={colors.expense} size={28} />
      </View>
      <AppText variant="h3" style={styles.title}>
        {title}
      </AppText>
      {message ? (
        <AppText variant="bodySm" color="textSecondary" style={styles.message}>
          {message}
        </AppText>
      ) : null}
      {onRetry ? (
        <Button label={t.common.retry} onPress={onRetry} variant="secondary" style={styles.btn} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: "center", padding: spacing.xxl, gap: spacing.sm },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.sm,
  },
  title: { textAlign: "center" },
  message: { textAlign: "center", maxWidth: 320 },
  btn: { marginTop: spacing.sm, minWidth: 160 },
});
