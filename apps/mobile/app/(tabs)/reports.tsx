import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import {
  currentPeriod,
  formatArabicDate,
  formatArabicMonth,
  lastPeriodKeys,
  localISODate,
  periodForKey,
  shiftMonthKey,
} from "@mizan/shared";
import { ChevronLeft, ChevronRight, BarChart3 } from "lucide-react-native";
import { useTheme } from "@/core/theme/ThemeProvider";
import { layout, radius, spacing } from "@/core/theme/tokens";
import { t } from "@/core/i18n/strings";
import { AppText } from "@/components/ui/AppText";
import { Card } from "@/components/ui/Card";
import { Loading } from "@/components/ui/Loading";
import { AmountText } from "@/components/ui/AmountText";
import { EmptyState } from "@/components/ui/EmptyState";
import { Screen } from "@/components/ui/Screen";
import { useDbQuery } from "@/core/hooks/useDbQuery";
import { useAppStore } from "@/store/appStore";
import { getDb } from "@/db";
import { periodTotals, categoryBreakdown, monthlyTotals, biggestExpenseDay } from "@/db/repositories/reports";

export default function ReportsScreen() {
  const { colors } = useTheme();
  const settings = useAppStore((s) => s.settings);
  const today = localISODate();
  const basePeriod = useMemo(
    () => currentPeriod(today, settings.monthStartDay),
    [today, settings.monthStartDay],
  );
  // 0 = current period, 1 = previous, ...
  const [offset, setOffset] = useState(0);
  const period = useMemo(
    () => periodForKey(shiftMonthKey(basePeriod.key, -offset), settings.monthStartDay),
    [basePeriod.key, offset, settings.monthStartDay],
  );

  const { data, loading } = useDbQuery(async () => {
    const db = getDb();
    const totals = await periodTotals(db, period, settings.currency);
    const cats = await categoryBreakdown(db, period, settings.currency, "expense");
    const keys = lastPeriodKeys(period.key, 6);
    const periods = keys.map((k) => periodForKey(k, settings.monthStartDay));
    const trend = await monthlyTotals(db, periods, settings.currency);
    const biggestDay = await biggestExpenseDay(db, period, settings.currency);
    return { totals, cats, trend, biggestDay };
  }, [period.key, period.start, period.end, settings.currency, settings.monthStartDay]);

  if (loading && !data) return <Loading />;

  const totals = data?.totals;
  const cats = data?.cats ?? [];
  const trend = data?.trend ?? [];
  const maxTrend = Math.max(1, ...trend.map((p) => Math.max(p.netExpenseMinor, p.incomeMinor)));
  const income = totals?.incomeMinor ?? 0;
  const netExpense = totals?.netExpenseMinor ?? 0;
  const saved = income - netExpense;
  const savingsRate = income > 0 ? Math.round((saved * 1000) / income) / 10 : null;

  return (
    <Screen contentStyle={styles.content}>
      <AppText variant="h1">{t.reports.title}</AppText>

      <View style={styles.periodRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.reports.previousPeriod}
          onPress={() => setOffset((value) => value + 1)}
          hitSlop={8}
          style={styles.navBtn}
        >
          <ChevronRight size={20} color={colors.text} />
        </Pressable>

        <View style={styles.periodLabel}>
          <AppText variant="bodyMedium" align="center">{formatArabicMonth(period.key)}</AppText>
          <AppText variant="caption" color="textMuted" align="center" direction="ltr">
            {formatArabicDate(period.start)} — {formatArabicDate(period.end)}
          </AppText>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.reports.nextPeriod}
          disabled={offset === 0}
          onPress={() => setOffset((value) => Math.max(0, value - 1))}
          hitSlop={8}
          style={[styles.navBtn, offset === 0 && styles.navBtnDisabled]}
        >
          <ChevronLeft size={20} color={colors.text} />
        </Pressable>
      </View>

      {offset > 0 ? (
        <Pressable onPress={() => setOffset(0)} style={[styles.todayChip, { backgroundColor: colors.primarySoft }]}>
          <AppText variant="label" style={{ color: colors.primary }}>{t.reports.currentPeriod}</AppText>
        </Pressable>
      ) : null}

      <View style={styles.statsRow}>
        <Card style={styles.statCard}>
          <AppText variant="caption" color="textMuted">{t.dashboard.spent}</AppText>
          <AmountText
            minor={netExpense}
            variant="amountMd"
            type="expense"
            numberOfLines={1}
            adjustsFontSizeToFit
          />
        </Card>
        <Card style={styles.statCard}>
          <AppText variant="caption" color="textMuted">{t.dashboard.income}</AppText>
          <AmountText
            minor={income}
            variant="amountMd"
            type="income"
            numberOfLines={1}
            adjustsFontSizeToFit
          />
        </Card>
      </View>

      <Card style={styles.savingsCard}>
        <View style={styles.savingsHeader}>
          <View>
            <AppText variant="caption" color="textMuted">{t.reports.savings}</AppText>
            <AppText variant="micro" color="textMuted">{t.reports.savingsHint}</AppText>
          </View>
          {savingsRate !== null ? (
            <AppText variant="label" color={saved >= 0 ? "income" : "expense"}>
              {t.reports.savingsRate} {savingsRate}%
            </AppText>
          ) : null}
        </View>
        {income > 0 ? (
          <AmountText
            minor={Math.abs(saved)}
            variant="amountLg"
            type={saved >= 0 ? "income" : "expense"}
            numberOfLines={1}
            adjustsFontSizeToFit
          />
        ) : (
          <AppText variant="bodySm" color="textMuted">{t.reports.noIncome}</AppText>
        )}
      </Card>

      <Card>
        <AppText variant="h3" style={{ marginBottom: spacing.md }}>{t.reports.monthlyTrend}</AppText>
        {trend.length === 0 ? (
          <AppText variant="bodySm" color="textMuted">{t.reports.noData}</AppText>
        ) : (
          <View style={styles.trendChart}>
            {trend.map((point) => {
              const expenseH = Math.max(2, (Math.max(0, point.netExpenseMinor) / maxTrend) * 120);
              const incomeH = Math.max(2, (point.incomeMinor / maxTrend) * 120);
              const isCurrent = point.periodKey === period.key;
              return (
                <View key={point.periodKey} style={styles.trendCol}>
                  <View style={styles.trendBars}>
                    <View style={[styles.trendBar, { height: incomeH, backgroundColor: colors.incomeSoft, borderColor: colors.income }]} />
                    <View style={[styles.trendBar, { height: expenseH, backgroundColor: colors.expenseSoft, borderColor: colors.expense }]} />
                  </View>
                  <AppText
                    variant="micro"
                    color={isCurrent ? "text" : "textMuted"}
                    align="center"
                    direction="ltr"
                  >
                    {point.periodKey.slice(5)}
                  </AppText>
                </View>
              );
            })}
          </View>
        )}
        <View style={styles.legend}>
          <LegendDot color={colors.expense} label={t.transactions.expense} />
          <LegendDot color={colors.income} label={t.transactions.income} />
        </View>
      </Card>

      <Card>
        <AppText variant="h3" style={{ marginBottom: spacing.md }}>{t.reports.categoryBreakdown}</AppText>
        {cats.length === 0 ? (
          <EmptyState icon={<BarChart3 size={24} color={colors.primary} />} title={t.reports.noData} message={t.reports.noDataBody} />
        ) : (
          <View style={{ gap: spacing.md }}>
            {cats.map((cat) => (
              <View key={cat.categoryId} style={styles.catRow}>
                <View style={styles.catMeta}>
                  <AppText variant="bodyMedium" numberOfLines={1} style={{ flexShrink: 1 }}>{cat.name}</AppText>
                  <AmountText minor={cat.totalMinor} variant="amountSm" type="expense" />
                </View>
                <View style={[styles.barTrack, { backgroundColor: colors.surfaceMuted }]}>
                  <View style={[styles.barFill, { width: `${Math.max(2, Math.min(100, cat.percent))}%`, backgroundColor: cat.color }]} />
                </View>
                <AppText variant="caption" color="textMuted">{cat.percent}%</AppText>
              </View>
            ))}
          </View>
        )}
      </Card>

      {data?.biggestDay ? (
        <Card>
          <AppText variant="label" color="textMuted">{t.reports.biggestDay}</AppText>
          <AppText variant="h3" style={{ marginTop: spacing.xs }}>
            {formatArabicDate(data.biggestDay.date)}
          </AppText>
          <AmountText minor={data.biggestDay.totalMinor} variant="amountMd" type="expense" />
        </Card>
      ) : null}
    </Screen>
  );
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <AppText variant="caption" color="textMuted">{label}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.lg, paddingTop: spacing.sm },
  periodRow: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: undefined,
  },
  navBtn: {
    width: layout.minTouch,
    height: layout.minTouch,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  navBtnDisabled: { opacity: 0.25 },
  periodLabel: { flex: 1, gap: 2 },
  todayChip: {
    alignSelf: "center",
    minHeight: 36,
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
  },
  statsRow: { flexDirection: "row-reverse", gap: spacing.md },
  statCard: { flex: 1, minWidth: 0, gap: spacing.xs },
  savingsCard: { gap: spacing.sm },
  savingsHeader: {
    flexDirection: "row-reverse",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  trendChart: { flexDirection: "row-reverse", alignItems: "flex-end", justifyContent: "space-between", height: 150, gap: 4 },
  trendCol: { flex: 1, alignItems: "center", gap: spacing.xs },
  trendBars: { flexDirection: "row", alignItems: "flex-end", gap: 2, height: 120 },
  trendBar: { width: 8, borderRadius: 4, borderWidth: 1 },
  legend: { flexDirection: "row-reverse", gap: spacing.lg, marginTop: spacing.md, justifyContent: "center" },
  legendItem: { flexDirection: "row-reverse", alignItems: "center", gap: spacing.xs },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  catRow: { gap: spacing.xs },
  catMeta: { flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", gap: spacing.sm },
  barTrack: { height: 8, borderRadius: 4, overflow: "hidden" },
  barFill: { height: "100%", borderRadius: 4 },
});
