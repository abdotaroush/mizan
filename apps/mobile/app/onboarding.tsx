import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { Check, Shield, Smartphone, Zap } from "lucide-react-native";
import { CURRENCIES, DEFAULT_CURRENCY_CODE } from "@mizan/shared";
import { useTheme } from "@/core/theme/ThemeProvider";
import { radius, spacing } from "@/core/theme/tokens";
import { t } from "@/core/i18n/strings";
import { AppText } from "@/components/ui/AppText";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { Screen } from "@/components/ui/Screen";
import { useAppStore, notifyDataChanged } from "@/store/appStore";
import { getDb } from "@/db";
import { updateSettings } from "@/db/repositories/settings";
import { upsertBudget } from "@/db/repositories/budgets";
import { parseAmountToMinor, getCurrency } from "@mizan/shared";

export default function OnboardingScreen() {
  const { colors } = useTheme();
  const settings = useAppStore((s) => s.settings);
  const setSettings = useAppStore((s) => s.setSettings);
  const [step, setStep] = useState(0);
  const [currency, setCurrency] = useState(settings.currency || DEFAULT_CURRENCY_CODE);
  const [budget, setBudget] = useState("");
  const [name, setName] = useState(settings.displayName ?? "");
  const [saving, setSaving] = useState(false);

  const finish = async () => {
    setSaving(true);
    try {
      const db = getDb();
      const next = await updateSettings(db, {
        currency,
        displayName: name.trim() || null,
        onboardingCompleted: true,
      });
      const cur = getCurrency(currency);
      const minor = parseAmountToMinor(budget, cur.exponent);
      if (minor && minor > 0) {
        await upsertBudget(db, { scope: "total", limitMinor: minor, currency });
      }
      setSettings(next);
      notifyDataChanged();
      router.replace("/(tabs)");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen scroll padded edges={["top", "bottom", "left", "right"]}>
      <View style={styles.container}>
        {step === 0 ? (
          <View style={styles.step}>
            <View style={[styles.heroIcon, { backgroundColor: colors.primarySoft }]}>
              <AppText variant="display" style={{ color: colors.primary }}>
                م
              </AppText>
            </View>
            <AppText variant="display" align="center">
              {t.onboarding.welcomeTitle}
            </AppText>
            <AppText variant="body" color="textSecondary" align="center" style={styles.body}>
              {t.onboarding.welcomeBody}
            </AppText>
            <View style={styles.features}>
              {[
                { icon: Zap, label: t.onboarding.featureFast },
                { icon: Smartphone, label: t.onboarding.featureOffline },
                { icon: Shield, label: t.onboarding.featurePrivate },
              ].map(({ icon: Icon, label }) => (
                <View key={label} style={[styles.featureRow, { borderColor: colors.border }]}>
                  <View style={[styles.featureIcon, { backgroundColor: colors.primarySoft }]}>
                    <Icon size={18} color={colors.primary} />
                  </View>
                  <AppText variant="bodyMedium">{label}</AppText>
                </View>
              ))}
            </View>
            <Button label={t.onboarding.start} onPress={() => setStep(1)} fullWidth />
          </View>
        ) : step === 1 ? (
          <View style={styles.step}>
            <AppText variant="micro" color="textMuted">
              {t.onboarding.currencyStep}
            </AppText>
            <AppText variant="h1">{t.onboarding.stepCurrencyTitle}</AppText>
            <AppText variant="body" color="textSecondary" style={styles.body}>
              {t.onboarding.stepCurrencyBody}
            </AppText>
            <View style={styles.currencyList}>
              {CURRENCIES.map((c) => {
                const selected = c.code === currency;
                return (
                  <Pressable
                    key={c.code}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => setCurrency(c.code)}
                    style={[
                      styles.currencyRow,
                      {
                        backgroundColor: selected ? colors.primarySoft : colors.surface,
                        borderColor: selected ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <View style={styles.currencyInfo}>
                      <AppText variant="bodyMedium">{c.nameAr}</AppText>
                      <AppText variant="caption" color="textMuted">
                        {c.code} · {c.symbol}
                      </AppText>
                    </View>
                    {selected ? <Check size={18} color={colors.primary} /> : null}
                  </Pressable>
                );
              })}
            </View>
            <Button label={t.common.next} onPress={() => setStep(2)} fullWidth />
          </View>
        ) : step === 2 ? (
          <View style={styles.step}>
            <AppText variant="h1">{t.onboarding.stepBudgetTitle}</AppText>
            <AppText variant="body" color="textSecondary" style={styles.body}>
              {t.onboarding.stepBudgetBody}
            </AppText>
            <TextField
              label={t.budget.total}
              value={budget}
              onChangeText={setBudget}
              placeholder={t.onboarding.stepBudgetPlaceholder}
              keyboardType="decimal-pad"
              inputMode="decimal"
            />
            <View style={styles.actions}>
              <Button label={t.common.next} onPress={() => setStep(3)} fullWidth />
              <Button label={t.onboarding.skipForNow} onPress={() => setStep(3)} variant="ghost" fullWidth />
            </View>
          </View>
        ) : (
          <View style={styles.step}>
            <AppText variant="h1">{t.onboarding.stepNameTitle}</AppText>
            <AppText variant="body" color="textSecondary" style={styles.body}>
              {t.onboarding.stepNameBody}
            </AppText>
            <TextField
              label={t.settings.displayName}
              value={name}
              onChangeText={setName}
              placeholder={t.onboarding.stepNamePlaceholder}
              autoCapitalize="words"
            />
            <Button label={t.onboarding.finish} onPress={finish} loading={saving} fullWidth />
          </View>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingTop: spacing.xxxl },
  step: { gap: spacing.lg },
  heroIcon: { width: 88, height: 88, borderRadius: 44, alignSelf: "center", alignItems: "center", justifyContent: "center", marginBottom: spacing.sm },
  body: { lineHeight: 26 },
  features: { gap: spacing.sm, marginVertical: spacing.md },
  featureRow: { flexDirection: "row-reverse", alignItems: "center", gap: spacing.md, padding: spacing.md, borderWidth: 1, borderRadius: radius.md },
  featureIcon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  currencyList: { gap: spacing.sm },
  currencyRow: { minHeight: 64, flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, gap: spacing.md },
  currencyInfo: { alignItems: "flex-end", gap: 2 },
  actions: { gap: spacing.sm, marginTop: spacing.sm },
});
