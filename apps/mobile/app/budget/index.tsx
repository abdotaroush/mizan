import { useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ArrowRight } from "lucide-react-native";
import { router } from "expo-router";
import { currentPeriod, getCurrency, localISODate, parseAmountToMinor } from "@mizan/shared";
import { useTheme } from "@/core/theme/ThemeProvider";
import { layout, radius, spacing } from "@/core/theme/tokens";
import { t } from "@/core/i18n/strings";
import { AppText } from "@/components/ui/AppText";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { Loading } from "@/components/ui/Loading";
import { AmountText } from "@/components/ui/AmountText";
import { CategoryIcon } from "@/components/categories/CategoryIcon";
import { useDbQuery } from "@/core/hooks/useDbQuery";
import { useResponsive } from "@/core/hooks/useResponsive";
import { useAppStore, notifyDataChanged } from "@/store/appStore";
import { getDb } from "@/db";
import { getBudgetOverview, upsertBudget } from "@/db/repositories/budgets";
import { listCategories } from "@/db/repositories/categories";

export default function BudgetScreen() {
  const { colors } = useTheme();
  const { gridTileWidth, isTablet } = useResponsive();
  // The grid sits inside the screen padding *and* a padded card, and the
  // content column is capped on tablets. Deriving the tile width from the raw
  // window width made tiles overflow the card on iPad-size screens.
  const tileWidth = gridTileWidth(spacing.lg * 4);
  const settings = useAppStore((s) => s.settings);
  const currency = getCurrency(settings.currency);
  const period = useMemo(() => currentPeriod(localISODate(), settings.monthStartDay), [settings.monthStartDay]);
  const [amount, setAmount] = useState("");
  const [catAmount, setCatAmount] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savingCat, setSavingCat] = useState(false);

  const { data, loading, refetch } = useDbQuery(async () => {
    const db = getDb();
    const [overview, expenseCategories] = await Promise.all([
      getBudgetOverview(db, period, settings.currency),
      listCategories(db, { kind: "expense", withUsage: true }),
    ]);
    return { overview, expenseCategories };
  }, [period.key, settings.currency]);

  const onSaveTotal = async () => {
    const minor = parseAmountToMinor(amount, currency.exponent);
    if (!minor) return Alert.alert(t.common.error, t.transactions.invalidAmount);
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

  const onSaveCategoryBudget = async () => {
    if (!selectedCategoryId) return Alert.alert(t.common.error, t.transactions.categoryRequired);
    const minor = parseAmountToMinor(catAmount, currency.exponent);
    if (!minor) return Alert.alert(t.common.error, t.transactions.invalidAmount);
    setSavingCat(true);
    try {
      await upsertBudget(getDb(), {
        scope: "category",
        categoryId: selectedCategoryId,
        limitMinor: minor,
        currency: currency.code,
      });
      setCatAmount("");
      notifyDataChanged();
      refetch();
    } catch (e) {
      Alert.alert(t.common.error, e instanceof Error ? e.message : t.errors.generic);
    } finally {
      setSavingCat(false);
    }
  };

  if (loading && !data) return <Loading />;
  const total = data?.overview.total;
  const categories = data?.expenseCategories ?? [];
  const categoryBudgets = data?.overview.categories ?? [];

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.bg }]} edges={["top", "bottom"]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.common.back}
          onPress={() => router.back()}
          hitSlop={10}
          style={styles.iconBtn}
        >
          <ArrowRight size={22} color={colors.text} />
        </Pressable>
        <AppText variant="h3">{t.budget.title}</AppText>
        <View style={styles.headerSpacer} />
      </View>
      <ScrollView
        contentContainerStyle={[styles.content, isTablet && styles.wideContent]}
        keyboardShouldPersistTaps="handled"
      >
        <Card style={{ gap: spacing.md }}>
          <AppText variant="h3">{t.budget.total}</AppText>
          <AppText variant="bodySm" color="textSecondary">{t.budget.totalHint}</AppText>
          {total ? (
            <View style={{ gap: spacing.sm }}>
              <View style={[styles.progressTrack, { backgroundColor: colors.surfaceMuted }]}>
                <View style={[styles.progressFill, { width: `${Math.min(100, total.percent)}%`, backgroundColor: total.isOver ? colors.expense : colors.primary }]} />
              </View>
              <View style={styles.row}><AppText variant="bodySm" color="textMuted">{t.budget.spent}</AppText><AmountText minor={total.spentMinor} variant="bodyMedium" type="expense" /></View>
              <View style={styles.row}><AppText variant="bodySm" color="textMuted">{t.budget.remaining}</AppText><AmountText minor={Math.max(0, total.remainingMinor)} variant="bodyMedium" type={total.isOver ? "expense" : "income"} /></View>
              <View style={styles.row}><AppText variant="bodySm" color="textMuted">{t.budget.limit}</AppText><AmountText minor={total.budget.limitMinor} variant="bodyMedium" type="neutral" /></View>
            </View>
          ) : <AppText variant="bodySm" color="textMuted">{t.budget.noTotalBody}</AppText>}
          <TextField label={total ? t.budget.updateTotal : t.budget.setTotal} value={amount} onChangeText={setAmount} placeholder="0" keyboardType="decimal-pad" inputMode="decimal" />
          <Button label={t.common.save} onPress={onSaveTotal} loading={saving} fullWidth />
        </Card>

        <Card style={{ gap: spacing.md }}>
          <AppText variant="h3">{t.budget.categoryBudgets}</AppText>
          <View style={styles.catPickGrid}>
            {categories.map((cat) => {
              const selected = selectedCategoryId === cat.id;
              return (
                <Pressable key={cat.id} onPress={() => setSelectedCategoryId(cat.id)} style={[styles.catPick, { width: tileWidth, borderColor: selected ? cat.color : colors.border, backgroundColor: selected ? `${cat.color}12` : colors.surface }]}>
                  <CategoryIcon icon={cat.icon} color={cat.color} size={30} />
                  <AppText variant="caption" numberOfLines={1}>{cat.nameAr}</AppText>
                </Pressable>
              );
            })}
          </View>
          <TextField label={t.budget.limit} value={catAmount} onChangeText={setCatAmount} placeholder="0" keyboardType="decimal-pad" inputMode="decimal" />
          <Button label={t.budget.addCategoryBudget} onPress={onSaveCategoryBudget} loading={savingCat} fullWidth />
        </Card>

        {categoryBudgets.length > 0 ? (
          <Card style={{ gap: spacing.md }}>
            <AppText variant="h3">{t.budget.categoryBudgets}</AppText>
            {categoryBudgets.map((item) => (
              <View key={item.budget.id} style={{ gap: spacing.xs }}>
                <View style={styles.row}>
                  <AppText variant="bodyMedium">{item.categoryName ?? "—"}</AppText>
                  <AmountText minor={item.spentMinor} variant="amountSm" type="expense" />
                </View>
                <View style={[styles.progressTrack, { backgroundColor: colors.surfaceMuted }]}>
                  <View style={[styles.progressFill, { width: `${Math.min(100, item.percent)}%`, backgroundColor: item.isOver ? colors.expense : (item.categoryColor ?? colors.primary) }]} />
                </View>
                <View style={styles.row}>
                  <AppText variant="caption" color="textMuted">{Math.round(item.percent)}%</AppText>
                  <AmountText minor={item.budget.limitMinor} variant="caption" type="neutral" />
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
  header: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconBtn: { width: layout.minTouch, height: layout.minTouch, alignItems: "center", justifyContent: "center" },
  headerSpacer: { width: layout.minTouch },
  content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.huge },
  wideContent: { maxWidth: layout.maxContentWidth, width: "100%", alignSelf: "center" },
  progressTrack: { height: 8, borderRadius: 4, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 4 },
  row: { flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" },
  catPickGrid: { flexDirection: "row-reverse", flexWrap: "wrap", gap: spacing.sm },
  catPick: { minWidth: 68, alignItems: "center", paddingVertical: spacing.sm, paddingHorizontal: spacing.xs, borderWidth: 1, borderRadius: radius.md, gap: 4 },
});
