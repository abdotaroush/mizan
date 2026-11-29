import { addDays, localDateFromDate } from '@mizan/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { BarChart, ProgressBar, ShareBars } from '../../src/components/Charts';
import { ErrorState, LoadingState } from '../../src/components/Feedback';
import { Icon } from '../../src/components/Icon';
import { Card, Screen, SectionTitle } from '../../src/components/Layout';
import type { BudgetProgress } from '@mizan/shared';
import { useAppQuery } from '../../src/hooks/useAppQuery';
import { useMoney } from '../../src/hooks/useMoney';
import {
  formatPercent,
  formatPeriodLabel,
  formatShortDate,
  toDigitStyle,
} from '../../src/logic/labels';
import { isRtl } from '../../src/platform';
import { useAppSettings } from '../../src/providers/AppProvider';
import { useTheme } from '../../src/theme/ThemeProvider';
import { spacing } from '../../src/theme/tokens';

export default function ReportsScreen() {
  const settings = useAppSettings();
  const formatMoney = useMoney();
  const { colors } = useTheme();
  const digits = settings.digits;
  const today = localDateFromDate(new Date());
  const [reference, setReference] = useState<string | null>(null);

  const report = useAppQuery(['report', reference, today], (data) =>
    data.reports.getPeriodReport(reference ?? undefined),
  );
  const trend = useAppQuery(['trend', reference, today], (data) =>
    data.reports.getTrend(6, reference ?? undefined),
  );

  if (report.isLoading) {
    return (
      <Screen title="التقارير" scroll={false}>
        <LoadingState />
      </Screen>
    );
  }
  if (report.isError || !report.data) {
    return (
      <Screen title="التقارير">
        <ErrorState message="تعذر إنشاء التقرير." onRetry={() => report.refetch()} />
      </Screen>
    );
  }

  const data = report.data;
  const canGoNext = !data.isCurrentPeriod;
  const hasActivity = data.expenseMinor > 0 || data.incomeMinor > 0;
  const budgetColor = (progress: BudgetProgress) =>
    progress.status === 'over'
      ? colors.danger
      : progress.status === 'warning'
        ? colors.warning
        : colors.primary;

  return (
    <Screen title="التقارير">
      <View style={styles.navigator}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="الفترة السابقة"
          hitSlop={12}
          onPress={() => setReference(addDays(data.period.start, -1))}
        >
          <Icon name={isRtl() ? 'chevron-forward' : 'chevron-back'} color={colors.text} />
        </Pressable>
        <AppText variant="heading">
          {formatPeriodLabel(data.period.start, data.period.endExclusive, digits)}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="الفترة التالية"
          accessibilityState={{ disabled: !canGoNext }}
          disabled={!canGoNext}
          hitSlop={12}
          onPress={() => setReference(data.period.endExclusive)}
          style={{ opacity: canGoNext ? 1 : 0.3 }}
        >
          <Icon name={isRtl() ? 'chevron-back' : 'chevron-forward'} color={colors.text} />
        </Pressable>
      </View>

      {!hasActivity ? (
        <Card>
          <AppText tone="muted">
            لا توجد بيانات في هذه الفترة. سجّل معاملات لتظهر التقارير هنا.
          </AppText>
        </Card>
      ) : null}

      <View style={styles.row}>
        <Card style={styles.flex}>
          <AppText variant="label" tone="muted">
            الدخل
          </AppText>
          <AppText variant="heading" tone="income">
            {formatMoney(data.incomeMinor)}
          </AppText>
          <AppText variant="caption" tone="muted">
            {`السابقة: ${formatMoney(data.previousIncomeMinor)}`}
          </AppText>
        </Card>
        <Card style={styles.flex}>
          <AppText variant="label" tone="muted">
            المصروف
          </AppText>
          <AppText variant="heading" tone="expense">
            {formatMoney(data.expenseMinor)}
          </AppText>
          <AppText variant="caption" tone="muted">
            {`السابقة: ${formatMoney(data.previousExpenseMinor)}`}
          </AppText>
        </Card>
      </View>
      <View style={styles.row}>
        <Card style={styles.flex}>
          <AppText variant="label" tone="muted">
            الصافي
          </AppText>
          <AppText variant="heading" tone={data.netMinor >= 0 ? 'income' : 'expense'}>
            {formatMoney(data.netMinor)}
          </AppText>
        </Card>
        <Card style={styles.flex}>
          <AppText variant="label" tone="muted">
            متوسط الإنفاق اليومي
          </AppText>
          <AppText variant="heading">{formatMoney(data.averageDailyExpenseMinor)}</AppText>
        </Card>
      </View>

      {trend.data && trend.data.some((point) => point.incomeMinor > 0 || point.expenseMinor > 0) ? (
        <Card>
          <SectionTitle title="الدخل مقابل المصروف" />
          <BarChart
            points={trend.data.map((point) => ({
              key: point.period.start,
              value: point.expenseMinor,
              label: toDigitStyle(String(Number(point.period.start.slice(5, 7))), digits),
            }))}
            secondary={trend.data.map((point) => point.incomeMinor)}
            secondaryColor={colors.income}
            color={colors.expense}
            height={130}
          />
          <View style={styles.legend}>
            <Legend color={colors.income} label="دخل" />
            <Legend color={colors.expense} label="مصروف" />
          </View>
        </Card>
      ) : null}

      {data.expenseByCategory.length > 0 ? (
        <Card>
          <SectionTitle title="المصروف حسب التصنيف" />
          {data.topCategories.length > 0 ? (
            <AppText variant="label" tone="muted">
              {`الأعلى إنفاقًا: ${data.topCategories.map((share) => share.name).join('، ')}`}
            </AppText>
          ) : null}
          <ShareBars
            digitStyle={digits}
            rows={data.expenseByCategory.map((share) => ({
              key: share.categoryId,
              icon: share.icon,
              name: share.name,
              amountText: formatMoney(share.totalMinor),
              shareBasisPoints: share.shareBasisPoints,
              color: share.color,
            }))}
          />
        </Card>
      ) : null}

      {data.expenseMinor > 0 ? (
        <Card>
          <SectionTitle title="الإنفاق اليومي" />
          <BarChart
            points={data.daily.map((point, index, all) => ({
              key: point.date,
              value: point.totalMinor,
              label:
                index === 0 || index === all.length - 1 || (index + 1) % 5 === 0
                  ? toDigitStyle(String(Number(point.date.slice(8))), digits)
                  : '',
            }))}
            color={colors.primary}
          />
        </Card>
      ) : null}

      {data.weekly.some((week) => week.totalMinor > 0) ? (
        <Card>
          <SectionTitle title="الإنفاق الأسبوعي" />
          {data.weekly.map((week) => (
            <View key={week.weekStart} style={styles.weekRow}>
              <AppText variant="label" tone="muted">
                {`أسبوع ${formatShortDate(week.weekStart, digits)}`}
              </AppText>
              <AppText variant="label" weight="semibold">
                {formatMoney(week.totalMinor)}
              </AppText>
            </View>
          ))}
        </Card>
      ) : null}

      {data.incomeByCategory.length > 0 ? (
        <Card>
          <SectionTitle title="مصادر الدخل" />
          <ShareBars
            digitStyle={digits}
            rows={data.incomeByCategory.map((share) => ({
              key: share.categoryId,
              icon: share.icon,
              name: share.name,
              amountText: formatMoney(share.totalMinor),
              shareBasisPoints: share.shareBasisPoints,
              color: share.color,
            }))}
          />
        </Card>
      ) : null}

      {data.overallBudget || data.categoryBudgets.length > 0 ? (
        <Card>
          <SectionTitle title="أداء الميزانية" />
          {data.overallBudget ? (
            <View style={styles.gap}>
              <View style={styles.weekRow}>
                <AppText variant="label" weight="semibold">
                  الميزانية الكلية
                </AppText>
                <AppText variant="label" tone="muted">
                  {`${formatMoney(data.overallBudget.spentMinor)} / ${formatMoney(data.overallBudget.budgetMinor)}`}
                </AppText>
              </View>
              <ProgressBar
                ratio={data.overallBudget.usedBasisPoints / 10000}
                color={budgetColor(data.overallBudget)}
              />
            </View>
          ) : null}
          {data.categoryBudgets.map((entry) => (
            <View key={entry.categoryId} style={styles.gap}>
              <View style={styles.weekRow}>
                <AppText variant="label">{`${entry.icon} ${entry.name}`}</AppText>
                <AppText variant="label" tone="muted">
                  {formatPercent(entry.progress.usedBasisPoints, digits)}
                </AppText>
              </View>
              <ProgressBar
                ratio={entry.progress.usedBasisPoints / 10000}
                color={budgetColor(entry.progress)}
                height={8}
              />
            </View>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <AppText variant="caption" tone="muted">
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: spacing.md },
  navigator: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  legend: { flexDirection: 'row', gap: spacing.lg, justifyContent: 'center' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  dot: { width: 10, height: 10, borderRadius: 5 },
  weekRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  gap: { gap: spacing.xs },
});
