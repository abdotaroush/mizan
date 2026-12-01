import { useCallback, useMemo } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Plus, TrendingDown, TrendingUp, Wallet } from "lucide-react-native";
import { currentPeriod, formatArabicMonth, daysBetween, localISODate } from "@mizan/shared";
import { useTheme } from "@/core/theme/ThemeProvider";
import { layout, radius, spacing } from "@/core/theme/tokens";
import { t } from "@/core/i18n/strings";
import { AppText } from "@/components/ui/AppText";
import { AmountText } from "@/components/ui/AmountText";
import { Card } from "@/components/ui/Card";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { Loading } from "@/components/ui/Loading";
import { TransactionRow } from "@/components/transactions/TransactionRow";
import { useDbQuery } from "@/core/hooks/useDbQuery";
import { useResponsive } from "@/core/hooks/useResponsive";
import { useAppStore } from "@/store/appStore";
import { getDb } from "@/db";
import { periodTotals, categoryBreakdown, totalBalance } from "@/db/repositories/reports";
import { getBudgetOverview } from "@/db/repositories/budgets";
import { listTransactions } from "@/db/repositories/transactions";

export default function DashboardScreen() {
  const { colors } = useTheme();
  const { isCompact, isTablet } = useResponsive();
  const settings = useAppStore((s) => s.settings);
  const today = localISODate();
  const period = useMemo(() => currentPeriod(today, settings.monthStartDay), [today, settings.monthStartDay]);
  const previousPeriod = useMemo(() => {
    const prev = currentPeriod(
      // a day before this period start
      (() => {
        const d = new Date(`${period.start}T00:00:00Z`);
        d.setUTCDate(d.getUTCDate() - 1);
        return d.toISOString().slice(0, 10);
      })(),
      settings.monthStartDay,
    );
    return prev;
  }, [period.start, settings.monthStartDay]);

  const { data, loading, refetch } = useDbQuery(async () => {
    const db = getDb();
    const [totals, prevTotals, balance, budget, breakdown, recent] = await Promise.all([
      periodTotals(db, period, settings.currency),
      periodTotals(db, previousPeriod, settings.currency),
      totalBalance(db, settings.currency),
      getBudgetOverview(db, period, settings.currency),
      categoryBreakdown(db, period, settings.currency, "expense"),
      listTransactions(db, { limit: 5, order: "date_desc", currency: settings.currency }),
    ]);
    return { totals, prevTotals, balance, budget, breakdown, recent };
  }, [period.key, period.start, period.end, previousPeriod.key, settings.currency]);

  const onRefresh = useCallback(() => refetch(), [refetch]);

  if (loading && !data) return <Loading />;

  const totals = data?.totals;
  const netExpense = totals?.netExpenseMinor ?? 0;
  const income = totals?.incomeMinor ?? 0;
  const balance = data?.balance ?? 0;
  const recent = data?.recent ?? [];
  const breakdown = (data?.breakdown ?? []).slice(0, 3);
  const budgetProgress = data?.budget.total;
  const prevNet = data?.prevTotals.netExpenseMinor ?? 0;
  const diff = netExpense - prevNet;
  const daysElapsed = Math.max(1, daysBetween(period.start, today) + 1);
  const avgDaily = Math.round(netExpense / daysElapsed);

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.bg }]} edges={["top", "left", "right"]}>
      <ScrollView
        contentContainerStyle={[styles.content, isTablet && styles.contentTablet]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        <View style={styles.header}>
          <View>
            <AppText variant="caption" color="textMuted">
              {formatArabicMonth(period.key)}
            </AppText>
            <AppText variant="h1">{t.appName}</AppText>
          </View>
        </View>

        <Card style={styles.heroCard}>
          <AppText variant="label" color="textSecondary">
            {t.dashboard.spent}
          </AppText>
          <AmountText
            minor={netExpense}
            variant="amountXl"
            type="expense"
            numberOfLines={1}
            adjustsFontSizeToFit
          />
          <View style={[styles.heroRow, isCompact && styles.heroRowCompact]}>
            <View style={styles.heroStat}>
              <AppText variant="caption" color="textMuted">{t.dashboard.income}</AppText>
              <AmountText
                minor={income}
                variant="amountSm"
                type="income"
                numberOfLines={1}
                adjustsFontSizeToFit
                style={styles.heroStatAmount}
              />
            </View>
            {!isCompact ? <View style={[styles.heroDivider, { backgroundColor: colors.border }]} /> : null}
            <View style={styles.heroStat}>
              <AppText variant="caption" color="textMuted">{t.dashboard.balance}</AppText>
              <AmountText
                minor={Math.abs(balance)}
                variant="amountSm"
                type={balance >= 0 ? "income" : "expense"}
                numberOfLines={1}
                adjustsFontSizeToFit
                style={styles.heroStatAmount}
              />
            </View>
            {!isCompact ? <View style={[styles.heroDivider, { backgroundColor: colors.border }]} /> : null}
            <View style={styles.heroStat}>
              <AppText variant="caption" color="textMuted">{t.dashboard.dailyAverage}</AppText>
              <AmountText
                minor={avgDaily}
                variant="amountSm"
                type="neutral"
                numberOfLines={1}
                adjustsFontSizeToFit
                style={styles.heroStatAmount}
              />
            </View>
          </View>

          {prevNet > 0 ? (
            <View style={[styles.comparison, { backgroundColor: diff > 0 ? colors.expenseSoft : colors.incomeSoft }]}>
              {diff > 0 ? <TrendingUp size={14} color={colors.expense} /> : <TrendingDown size={14} color={colors.income} />}
              <AppText variant="caption" style={{ color: diff > 0 ? colors.expense : colors.income }}>
                {diff > 0 ? t.dashboard.spike : diff < 0 ? t.dashboard.drop : t.dashboard.same}
                {diff !== 0 ? ` · ${Math.abs(Math.round((diff / prevNet) * 100))}%` : ""}
              </AppText>
            </View>
          ) : null}
        </Card>

        <Card>
          <View style={styles.budgetHeader}>
            <AppText variant="h3">{t.dashboard.remainingBudget}</AppText>
            {budgetProgress ? (
              <AppText variant="caption" color="textMuted">
                {Math.min(100, Math.round(budgetProgress.percent))}%
              </AppText>
            ) : null}
          </View>
          {budgetProgress ? (
            <>
              <View style={[styles.progressTrack, { backgroundColor: colors.surfaceMuted }]}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${Math.min(100, Math.max(0, budgetProgress.percent))}%`,
                      backgroundColor: budgetProgress.isOver ? colors.expense : colors.primary,
                    },
                  ]}
                />
              </View>
              <View style={styles.budgetRow}>
                <AmountText minor={Math.max(0, budgetProgress.remainingMinor)} variant="bodyMedium" type={budgetProgress.isOver ? "expense" : "income"} />
                <AppText variant="caption" color="textMuted">
                  {t.common.of} <AmountText minor={budgetProgress.budget.limitMinor} variant="caption" type="neutral" />
                </AppText>
              </View>
            </>
          ) : (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/budget")}
              style={styles.setBudgetBtn}
            >
              <AppText variant="bodySm" style={{ color: colors.primary }}>{t.dashboard.setBudget}</AppText>
            </Pressable>
          )}
        </Card>

        {breakdown.length > 0 ? (
          <View>
            <SectionHeader title={t.dashboard.topCategories} />
            <Card padded={false}>
              {breakdown.map((item, idx) => (
                <View
                  key={item.categoryId}
                  style={[
                    styles.catRow,
                    idx < breakdown.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.border },
                  ]}
                >
                  <View style={styles.catInfo}>
                    <AppText variant="bodyMedium" numberOfLines={1}>{item.name}</AppText>
                    <AppText variant="caption" color="textMuted">{item.percent}%</AppText>
                  </View>
                  <View style={styles.catBarWrap}>
                    <View style={[styles.catBarTrack, { backgroundColor: colors.surfaceMuted }]}>
                      <View style={[styles.catBarFill, { width: `${item.percent}%`, backgroundColor: item.color }]} />
                    </View>
                  </View>
                  <AmountText minor={item.totalMinor} variant="amountSm" type="expense" />
                </View>
              ))}
            </Card>
          </View>
        ) : null}

        <View>
          <SectionHeader title={t.dashboard.recent} actionLabel={recent.length > 0 ? t.dashboard.viewAll : undefined} onAction={() => router.push("/(tabs)/history")} />
          {recent.length === 0 ? (
            <EmptyState
              icon={<Wallet size={28} color={colors.primary} />}
              title={t.dashboard.emptyTitle}
              message={t.dashboard.emptyBody}
              actionLabel={t.dashboard.addFirstExpense}
              onAction={() => router.push("/transaction/new?type=expense")}
            />
          ) : (
            <Card padded={false} style={{ paddingHorizontal: spacing.sm }}>
              {recent.map((item) => (
                <TransactionRow
                  key={item.id}
                  item={item}
                  showDate
                  onPress={() => router.push(`/transaction/${item.id}`)}
                />
              ))}
            </Card>
          )}
        </View>
      </ScrollView>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t.transactions.newExpense}
        onPress={() => router.push("/transaction/new?type=expense")}
        style={({ pressed }) => [styles.fab, { backgroundColor: colors.primary, opacity: pressed ? 0.9 : 1 }]}
      >
        <Plus color={colors.onPrimary} size={28} strokeWidth={2.5} />
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: 100 },
  contentTablet: { maxWidth: layout.maxContentWidth, width: "100%", alignSelf: "center" },
  header: { flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" },
  heroCard: { gap: spacing.sm },
  heroRow: { flexDirection: "row-reverse", marginTop: spacing.md, alignItems: "stretch" },
  heroRowCompact: { flexWrap: "wrap", rowGap: spacing.md, justifyContent: "space-around" },
  heroStat: { flexGrow: 1, flexBasis: 0, minWidth: 0, alignItems: "center", gap: 2 },
  heroStatAmount: { width: "100%", textAlign: "center" },
  heroDivider: { width: 1, height: 32, alignSelf: "center" },
  comparison: { flexDirection: "row-reverse", alignSelf: "flex-end", alignItems: "center", gap: spacing.xs, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.pill, marginTop: spacing.sm },
  budgetHeader: { flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.sm },
  progressTrack: { height: 8, borderRadius: 4, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 4 },
  budgetRow: { flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", marginTop: spacing.sm },
  setBudgetBtn: { minHeight: layout.minTouch, justifyContent: "center" },
  catRow: { flexDirection: "row-reverse", alignItems: "center", padding: spacing.md, gap: spacing.md },
  catInfo: { minWidth: 72, maxWidth: 110, flexShrink: 1, alignItems: "flex-end", gap: 2 },
  catBarWrap: { flex: 1 },
  catBarTrack: { height: 6, borderRadius: 3, overflow: "hidden" },
  catBarFill: { height: "100%", borderRadius: 3 },
  fab: { position: "absolute", left: spacing.xl, bottom: spacing.xl, width: 60, height: 60, borderRadius: 30, alignItems: "center", justifyContent: "center", elevation: 8, shadowOpacity: 0.2, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
});
