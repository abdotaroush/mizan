import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { BarChart, ProgressBar, ShareBars } from '../../src/components/Charts';
import { Button, FloatingButton } from '../../src/components/Controls';
import { EmptyState, ErrorState, LoadingState } from '../../src/components/Feedback';
import { Icon } from '../../src/components/Icon';
import { Card, Screen, SectionTitle } from '../../src/components/Layout';
import { TransactionRow } from '../../src/components/TransactionRow';
import type { DashboardData } from '../../src/data/types';
import { useAppQuery, useRefreshAll } from '../../src/hooks/useAppQuery';
import { useMoney } from '../../src/hooks/useMoney';
import { formatPercent, formatPeriodLabel, toDigitStyle } from '../../src/logic/labels';
import { useAppSettings } from '../../src/providers/AppProvider';
import { useTheme } from '../../src/theme/ThemeProvider';
import { spacing } from '../../src/theme/tokens';

export default function DashboardScreen() {
  const router = useRouter();
  const query = useAppQuery(['dashboard'], (data) => data.dashboard.getDashboard());
  const refreshAll = useRefreshAll();

  if (query.isLoading) {
    return (
      <Screen scroll={false}>
        <LoadingState />
      </Screen>
    );
  }
  if (query.isError || !query.data) {
    return (
      <Screen>
        <ErrorState message="حدث خطأ أثناء قراءة بياناتك." onRetry={() => query.refetch()} />
      </Screen>
    );
  }

  return (
    <>
      <Screen
        title="ميزان"
        refresh={{ refreshing: query.isRefetching, onRefresh: () => void refreshAll() }}
      >
        <DashboardContent dashboard={query.data} />
      </Screen>
      <FloatingButton label="إضافة معاملة" onPress={() => router.push('/add')} />
    </>
  );
}

function DashboardContent({ dashboard }: { dashboard: DashboardData }) {
  const router = useRouter();
  const settings = useAppSettings();
  const formatMoney = useMoney();
  const { colors } = useTheme();
  const digits = settings.digits;
  const budget = dashboard.budget;

  const statusColor =
    budget?.status === 'over'
      ? colors.danger
      : budget?.status === 'warning'
        ? colors.warning
        : colors.primary;
  const isExpenseUp = (dashboard.changeBasisPoints ?? 0) > 0;

  const chartPoints = dashboard.daily.map((point, index, all) => {
    const showLabel = index === 0 || index === all.length - 1 || (index + 1) % 5 === 0;
    return {
      key: point.date,
      value: point.totalMinor,
      label: showLabel ? toDigitStyle(String(Number(point.date.slice(8))), digits) : '',
    };
  });

  return (
    <>
      <AppText tone="muted" variant="label">
        {formatPeriodLabel(dashboard.period.start, dashboard.period.endExclusive, digits)}
      </AppText>

      <Card>
        {budget ? (
          <>
            <AppText tone="muted" variant="label">
              {budget.status === 'over'
                ? 'تجاوزت الميزانية بمقدار'
                : 'المتبقي من ميزانية هذه الفترة'}
            </AppText>
            <AppText
              variant="display"
              style={{ color: statusColor }}
              accessibilityLiveRegion="polite"
            >
              {formatMoney(
                budget.status === 'over' ? -budget.remainingMinor : budget.remainingMinor,
              )}
            </AppText>
            <ProgressBar ratio={budget.usedBasisPoints / 10000} color={statusColor} />
            <AppText variant="label" tone="muted">
              {`صرفت ${formatMoney(budget.spentMinor)} من ${formatMoney(budget.budgetMinor)} (${formatPercent(budget.usedBasisPoints, digits)})`}
            </AppText>
            {dashboard.dailyAllowanceMinor !== null ? (
              <AppText variant="label" weight="semibold">
                {`يمكنك صرف ${formatMoney(dashboard.dailyAllowanceMinor)} يوميًا لمدة ${toDigitStyle(String(dashboard.daysLeft), digits)} يوم`}
              </AppText>
            ) : null}
          </>
        ) : (
          <>
            <AppText tone="muted" variant="label">
              مصروفات هذه الفترة
            </AppText>
            <AppText variant="display" tone="expense">
              {formatMoney(dashboard.expenseMinor)}
            </AppText>
            <Button
              label="حدد ميزانية شهرية"
              variant="secondary"
              onPress={() => router.push('/budgets')}
            />
          </>
        )}
      </Card>

      <View style={styles.statRow}>
        <StatCard label="الدخل" value={formatMoney(dashboard.incomeMinor)} tone="income" />
        <StatCard label="المصروف" value={formatMoney(dashboard.expenseMinor)} tone="expense" />
      </View>
      <StatCard
        label="الرصيد الحالي"
        value={formatMoney(dashboard.balanceMinor)}
        tone="text"
        wide
      />

      {dashboard.changeBasisPoints !== null ? (
        <View style={styles.compareRow}>
          <Icon
            name={isExpenseUp ? 'trending-up' : 'trending-down'}
            color={isExpenseUp ? colors.expense : colors.income}
          />
          <AppText variant="label" tone="muted" style={styles.flex}>
            {dashboard.changeBasisPoints === 0
              ? 'إنفاقك مثل نفس الفترة السابقة حتى اليوم.'
              : `${formatPercent(Math.abs(dashboard.changeBasisPoints), digits)} ${
                  isExpenseUp ? 'أكثر' : 'أقل'
                } من إنفاق الفترة السابقة في نفس المدة.`}
          </AppText>
        </View>
      ) : null}

      <Card>
        <SectionTitle title="أين ذهبت أموالك" />
        {dashboard.categories.length === 0 ? (
          <AppText tone="muted">لا توجد مصروفات في هذه الفترة بعد.</AppText>
        ) : (
          <ShareBars
            digitStyle={digits}
            rows={dashboard.categories.slice(0, 5).map((share) => ({
              key: share.categoryId,
              icon: share.icon,
              name: share.name,
              amountText: formatMoney(share.totalMinor),
              shareBasisPoints: share.shareBasisPoints,
              color: share.color,
            }))}
          />
        )}
      </Card>

      {dashboard.expenseMinor > 0 ? (
        <Card>
          <SectionTitle title="الإنفاق اليومي" />
          <BarChart points={chartPoints} color={colors.primary} />
        </Card>
      ) : null}

      <SectionTitle
        title="آخر المعاملات"
        action={
          dashboard.recent.length > 0 ? (
            <Button label="عرض الكل" variant="ghost" onPress={() => router.push('/history')} />
          ) : undefined
        }
      />
      {dashboard.recent.length === 0 ? (
        <EmptyState
          icon="receipt-outline"
          title="لا توجد معاملات بعد"
          body="سجّل أول مصروف لك في ثوانٍ."
          actionLabel="أضف مصروفًا"
          onAction={() => router.push('/add')}
        />
      ) : (
        <View style={styles.list}>
          {dashboard.recent.map((item) => (
            <TransactionRow
              key={item.id}
              item={item}
              onPress={() =>
                router.push({ pathname: '/transaction/[id]', params: { id: item.id } })
              }
            />
          ))}
        </View>
      )}
    </>
  );
}

function StatCard({
  label,
  value,
  tone,
  wide,
}: {
  label: string;
  value: string;
  tone: 'income' | 'expense' | 'text';
  wide?: boolean;
}) {
  return (
    <Card style={wide ? undefined : styles.flex}>
      <AppText variant="label" tone="muted">
        {label}
      </AppText>
      <AppText variant="heading" tone={tone}>
        {value}
      </AppText>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  statRow: { flexDirection: 'row', gap: spacing.md },
  compareRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  list: { gap: spacing.sm },
});
