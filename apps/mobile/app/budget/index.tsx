import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ArrowRight } from "lucide-react-native";
import { router } from "expo-router";
import { currentPeriod, localISODate, parseAmountToMinor, getCurrency } from "@mizan/shared";
import { useTheme } from "@/core/theme/ThemeProvider";
import { radius, spacing } from "@/core/theme/tokens";
import { t } from "@/core/i18n/strings";
import { AppText } from "@/components/ui/AppText";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { Loading } from "@/components/ui/Loading";
import { AmountText } from "@/components/ui/AmountText";
import { useDbQuery } from "@/core/hooks/useDbQuery";
import { useAppStore, notifyDataChanged } from "@/store/appStore";
import { getDb } from "@/db";
import { getBudgetOverview, upsertBudget } from "@/db/repositories/budgets";

export default function BudgetScreen() {
  const { colors } = useTheme();
  const settings = useAppStore((s) => s.settings);
  const currency = getCurrency(settings.currency);
  const period = currentPeriod(localISODate(), settings.monthStartDay);
  const [amount, setAmount] = useState("");
  const [saving, setSaving] = useState(false);

  const { data, loading, refetch } = useDbQuery(async () => {
    return getBudgetOverview(getDb(), period, settings.currency);
  }, [period.key, settings.currency]);

  const onSave = async () => {
    const minor = parseAmountToMinor(amount, currency.exponent);
    if (!minor) {
      Alert.alert(t.common.error, t.transactions.invalidAmount);
      return;
    }
    setSaving(true);
    try {
      await upsertBudget(getDb(), { scope: "total", limitMinor: minor, currency: currency.code });
      setAmount("");
      notifyDataChanged();
      refetch();
    } catch (e) {
      Alert.alert(t.common.error, e instanceof Error ? e.message : t.errors.generic);
    } finally {
      setSaving(false);
    }
  };

  if (loading && !data) return <Loading />;

  const total = data?.total;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.bg }]} edges={["top", "bottom"]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.iconBtn}>
          <ArrowRight size={22} color={colors.text} />
        </Pressable>
        <AppText variant="h3">{t.budget.title}</AppText>
        <View style={{ width: 36 }} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <Card style={{ gap: spacing.md }}>
          <AppText variant="h3">{t.budget.total}</AppText>
          <AppText variant="bodySm" color="textSecondary">{t.budget.totalHint}</AppText>
          {total ? (
            <View style={{ gap: spacing.sm }}>
              <View style={[styles.progressTrack, { backgroundColor: colors.surfaceMuted }]}>
                <View style={[styles.progressFill, { width: `${Math.min(100, total.percent)}%`, backgroundColor: total.isOver ? colors.expense : colors.primary }]} />
              </View>
              <View style={styles.row}>
                <AppText variant="bodySm" color="textMuted">{t.budget.spent}</AppText>
                <AmountText minor={total.spentMinor} variant="bodyMedium" type="expense" />
              </View>
              <View style={styles.row}>
                <AppText variant="bodySm" color="textMuted">{t.budget.remaining}</AppText>
                <AmountText minor={Math.max(0, total.remainingMinor)} variant="bodyMedium" type={total.isOver ? "expense" : "income"} />
              </View>
              <View style={styles.row}>
                <AppText variant="bodySm" color="textMuted">{t.budget.limit}</AppText>
                <AmountText minor={total.budget.limitMinor} variant="bodyMedium" type="neutral" />
              </View>
            </View>
          ) : (
            <AppText variant="bodySm" color="textMuted">{t.budget.noTotalBody}</AppText>
          )}
          <TextField
            label={total ? t.budget.updateTotal : t.budget.setTotal}
            value={amount}
            onChangeText={setAmount}
            placeholder="0"
            keyboardType="decimal-pad"
            inputMode="decimal"
          />
          <Button label={t.common.save} onPress={onSave} loading={saving} fullWidth />
        </Card>

        {data?.categories && data.categories.length > 0 ? (
          <Card style={{ gap: spacing.md }}>
            <AppText variant="h3">{t.budget.categoryBudgets}</AppText>
            {data.categories.map((item) => (
              <View key={item.budget.id} style={{ gap: spacing.xs }}>
                <View style={styles.row}>
                  <AppText variant="bodyMedium">{item.categoryName ?? "—"}</AppText>
                  <AppText variant="caption" color="textMuted">{Math.round(item.percent)}%</AppText>
                </View>
                <View style={[styles.progressTrack, { backgroundColor: colors.surfaceMuted }]}>
                  <View style={[styles.progressFill, { width: `${Math.min(100, item.percent)}%`, backgroundColor: item.isOver ? colors.expense : (item.categoryColor ?? colors.primary) }]} />
                </View>
              </View>
            ))}
          </Card>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: 1 },
  iconBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  content: { padding: spacing.lg, gap: spacing.lg },
  progressTrack: { height: 8, borderRadius: 4, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 4 },
  row: { flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" },
});
