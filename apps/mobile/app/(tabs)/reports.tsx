import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { currentPeriod, lastPeriodKeys, periodForKey, formatArabicMonth, localISODate } from "@mizan/shared";
import { useTheme } from "@/core/theme/ThemeProvider";
import { radius, spacing } from "@/core/theme/tokens";
import { t } from "@/core/i18n/strings";
import { AppText } from "@/components/ui/AppText";
import { Card } from "@/components/ui/Card";
import { Loading } from "@/components/ui/Loading";
import { AmountText } from "@/components/ui/AmountText";
import { EmptyState } from "@/components/ui/EmptyState";
import { useDbQuery } from "@/core/hooks/useDbQuery";
import { useAppStore } from "@/store/appStore";
import { getDb } from "@/db";
import { periodTotals, categoryBreakdown, monthlyTotals, biggestExpenseDay } from "@/db/repositories/reports";
import { BarChart3 } from "lucide-react-native";

export default function ReportsScreen() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 768;
  const settings = useAppStore((s) => s.settings);
  const today = localISODate();
  const basePeriod = useMemo(() => currentPeriod(today, settings.monthStartDay), [today, settings.monthStartDay]);
  const [months, setMonths] = useState(1);
  const period = basePeriod;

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

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.bg }]} edges={["top"]}>
      <ScrollView contentContainerStyle={[styles.content, wide && styles.wideContent]}>
        <AppText variant="h1">{t.reports.title}</AppText>
        <AppText variant="bodySm" color="textMuted">{formatArabicMonth(period.key)}</AppText>

        <View style={styles.statsRow}>
          <Card style={styles.statCard}>
            <AppText variant="caption" color="textMuted">{t.dashboard.spent}</AppText>
            <AmountText minor={totals?.netExpenseMinor ?? 0} variant="amountMd" type="expense" />
          </Card>
          <Card style={styles.statCard}>
            <AppText variant="caption" color="textMuted">{t.dashboard.income}</AppText>
            <AmountText minor={totals?.incomeMinor ?? 0} variant="amountMd" type="income" />
          </Card>
        </View>

        <Card>
          <AppText variant="h3" style={{ marginBottom: spacing.md }}>{t.reports.monthlyTrend}</AppText>
          {trend.length === 0 ? (
            <AppText variant="bodySm" color="textMuted">{t.reports.noData}</AppText>
          ) : (
            <View style={styles.trendChart}>
              {trend.map((point) => {
                const expenseH = Math.max(2, (point.netExpenseMinor / maxTrend) * 120);
                const incomeH = Math.max(2, (point.incomeMinor / maxTrend) * 120);
                return (
                  <View key={point.periodKey} style={styles.trendCol}>
                    <View style={styles.trendBars}>
                      <View style={[styles.trendBar, { height: incomeH, backgroundColor: colors.incomeSoft, borderColor: colors.income }]} />
                      <View style={[styles.trendBar, { height: expenseH, backgroundColor: colors.expenseSoft, borderColor: colors.expense }]} />
                    </View>
                    <AppText variant="micro" color="textMuted">{point.periodKey.slice(5)}</AppText>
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
                    <AppText variant="bodyMedium">{cat.name}</AppText>
                    <AmountText minor={cat.totalMinor} variant="amountSm" type="expense" />
                  </View>
                  <View style={[styles.barTrack, { backgroundColor: colors.surfaceMuted }]}>
                    <View style={[styles.barFill, { width: `${Math.max(2, cat.percent)}%`, backgroundColor: cat.color }]} />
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
            <AppText variant="h3" style={{ marginTop: spacing.xs }}>{data.biggestDay.date}</AppText>
            <AmountText minor={data.biggestDay.totalMinor} variant="amountMd" type="expense" />
          </Card>
        ) : null}
      </ScrollView>
    </SafeAreaView>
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
  root: { flex: 1 },
  content: { padding: spacing.lg, paddingTop: spacing.xxxl, gap: spacing.lg, paddingBottom: spacing.huge },
  wideContent: { maxWidth: 760, width: "100%", alignSelf: "center" },
  statsRow: { flexDirection: "row-reverse", gap: spacing.md },
  statCard: { flex: 1, gap: spacing.xs },
  trendChart: { flexDirection: "row-reverse", alignItems: "flex-end", justifyContent: "space-between", height: 150, gap: 4 },
  trendCol: { flex: 1, alignItems: "center", gap: spacing.xs },
  trendBars: { flexDirection: "row", alignItems: "flex-end", gap: 2, height: 120 },
  trendBar: { width: 8, borderRadius: 4, borderWidth: 1 },
  legend: { flexDirection: "row-reverse", gap: spacing.lg, marginTop: spacing.md, justifyContent: "center" },
  legendItem: { flexDirection: "row-reverse", alignItems: "center", gap: spacing.xs },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  catRow: { gap: spacing.xs },
  catMeta: { flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" },
  barTrack: { height: 8, borderRadius: 4, overflow: "hidden" },
  barFill: { height: "100%", borderRadius: 4 },
});
