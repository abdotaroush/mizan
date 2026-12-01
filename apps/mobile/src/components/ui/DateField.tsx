import { useMemo } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { addDays, localISODate, toLatinDigits } from "@mizan/shared";
import { useTheme } from "@/core/theme/ThemeProvider";
import { radius, spacing } from "@/core/theme/tokens";
import { t } from "@/core/i18n/strings";
import { AppText } from "./AppText";
import { TextField } from "./TextField";

interface Props {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}

/**
 * Normalizes typed digits into `YYYY-MM-DD` while the user types. Accepts
 * Arabic-Indic digits too, so the field is usable with an Arabic keyboard.
 */
export function normalizeDateInput(raw: string): string {
  const digits = toLatinDigits(raw).replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 4) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`;
}

export function DateField({ label, value, onChange, error }: Props) {
  const { colors } = useTheme();
  const today = useMemo(() => localISODate(), []);
  const yesterday = useMemo(() => addDays(today, -1), [today]);

  return (
    <View style={styles.wrap}>
      <TextField
        label={label}
        value={value}
        onChangeText={(text) => onChange(normalizeDateInput(text))}
        placeholder="YYYY-MM-DD"
        keyboardType={Platform.OS === "ios" ? "number-pad" : "numeric"}
        inputMode="numeric"
        maxLength={10}
        autoCorrect={false}
        error={error}
        // Dates are machine-readable values: keep them LTR so bidi reordering
        // cannot move the year to the wrong end.
        style={styles.input}
      />
      <View style={styles.quickRow}>
        <QuickChip
          label={t.common.today}
          active={value === today}
          onPress={() => onChange(today)}
        />
        <QuickChip
          label={t.common.yesterday}
          active={value === yesterday}
          onPress={() => onChange(yesterday)}
        />
      </View>
    </View>
  );
}

function QuickChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: active ? colors.primarySoft : colors.surface,
          borderColor: active ? colors.primary : colors.border,
        },
      ]}
    >
      <AppText variant="label" style={{ color: active ? colors.primary : colors.textSecondary }}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  input: {
    textAlign: "left",
    writingDirection: "ltr",
    letterSpacing: 0.5,
  },
  quickRow: { flexDirection: "row-reverse", gap: spacing.sm },
  chip: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
});
