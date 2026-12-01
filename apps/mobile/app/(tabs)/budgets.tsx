import { parseAmount } from '../../../../packages/shared/src';
import type { BudgetProgress } from '../../../../packages/shared/src';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { ProgressBar } from '../../src/components/Charts';
import { Button, TextField } from '../../src/components/Controls';
import { EmptyState, ErrorState, LoadingState } from '../../src/components/Feedback';
import { Card, Screen, SectionTitle } from '../../src/components/Layout';
import { CategoryChips } from '../../src/components/Pickers';
import { BottomSheet } from '../../src/components/Sheet';
import { useAppQuery, useRefreshAll } from '../../src/hooks/useAppQuery';
import { useMoney } from '../../src/hooks/useMoney';
import { describeError } from '../../src/logic/errorMessages';
import { formatPercent, formatPeriodLabel } from '../../src/logic/labels';
import { useApp } from '../../src/providers/AppProvider';
import { useTheme } from '../../src/theme/ThemeProvider';
import { spacing } from '../../src/theme/tokens';

type EditTarget = { kind: 'overall' } | { kind: 'category'; categoryId: string | null };

export default function BudgetsScreen() {
  const { data, settings } = useApp();
  const formatMoney = useMoney();
  const { colors } = useTheme();
  const refreshAll = useRefreshAll();
  const digits = settings.digits;
  const overview = useAppQuery(['budgets'], (layer) => layer.budgetOverview.getOverview());
  const categories = useAppQuery(['expense-categories'], (layer) =>
    layer.categories.list('expense'),
  );

  const [target, setTarget] = useState<EditTarget | null>(null);
  const [amountText, setAmountText] = useState('');
  const [pickedCategory, setPickedCategory] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const colorFor = (progress: BudgetProgress) =>
    progress.status === 'over'
      ? colors.danger
      : progress.status === 'warning'
        ? colors.warning
        : colors.primary;

  function openSheet(next: EditTarget, currentMinor?: number) {
    setTarget(next);
    setPickedCategory(next.kind === 'category' ? next.categoryId : null);
    setAmountText(
      currentMinor ? formatMoney(currentMinor, { unit: 'none' }).replace(/[,٬]/g, '') : '',
    );
    setError(null);
  }

  async function save(clear = false) {
    if (!target) return;
    setError(null);
    setSaving(true);
    try {
      const amountMinor = clear ? 0 : parseAmount(amountText, settings.mainCurrency);
      if (target.kind === 'overall') await data.budgetOverview.setOverall(amountMinor);
      else {
        if (!pickedCategory) {
          setError('اختر تصنيفًا أولًا.');
          setSaving(false);
          return;
        }
        await data.budgetOverview.setCategory(pickedCategory, amountMinor);
      }
      await refreshAll();
      setTarget(null);
    } catch (caught) {
      setError(describeError(caught));
    }
    setSaving(false);
  }

  if (overview.isLoading) {
    return (
      <Screen title="الميزانية" scroll={false}>
        <LoadingState />
      </Screen>
    );
  }
  if (overview.isError || !overview.data) {
    return (
      <Screen title="الميزانية">
        <ErrorState message="تعذر تحميل الميزانية." onRetry={() => overview.refetch()} />
      </Screen>
    );
  }

  const info = overview.data;
  const budgetedIds = new Set(info.categories.map((entry) => entry.categoryId));
  const availableCategories = (categories.data ?? []).filter(
    (category) => !budgetedIds.has(category.id) || category.id === pickedCategory,
  );

  return (
    <Screen title="الميزانية">
      <AppText tone="muted" variant="label">
        {formatPeriodLabel(info.period.start, info.period.endExclusive, digits)}
      </AppText>

      <Card>
        <SectionTitle title="الميزانية الشهرية" />
        {info.overall ? (
          <>
            <AppText variant="title" style={{ color: colorFor(info.overall) }}>
              {formatMoney(
                info.overall.status === 'over'
                  ? -info.overall.remainingMinor
                  : info.overall.remainingMinor,
              )}
            </AppText>
            <AppText variant="label" tone="muted">
              {info.overall.status === 'over' ? 'تجاوز الميزانية' : 'متبقٍ'}
              {` · ${formatMoney(info.overall.spentMinor)} من ${formatMoney(info.overall.budgetMinor)}`}
            </AppText>
            <ProgressBar
              ratio={info.overall.usedBasisPoints / 10000}
              color={colorFor(info.overall)}
            />
            {info.overall.status !== 'ok' ? (
              <AppText variant="label" tone={info.overall.status === 'over' ? 'danger' : 'warning'}>
                {info.overall.status === 'over'
                  ? 'لقد تجاوزت ميزانيتك لهذه الفترة.'
                  : `اقتربت من حد الميزانية (${formatPercent(info.overall.usedBasisPoints, digits)}).`}
              </AppText>
            ) : null}
            <Button
              label="تعديل الميزانية"
              variant="secondary"
              onPress={() => openSheet({ kind: 'overall' }, info.overall?.budgetMinor)}
            />
          </>
        ) : (
          <EmptyState
            icon="wallet-outline"
            title="لم تحدد ميزانية بعد"
            body="حدد مبلغًا شهريًا لتعرف كم تبقّى لك كل يوم."
            actionLabel="حدد الميزانية"
            onAction={() => openSheet({ kind: 'overall' })}
          />
        )}
      </Card>

      <Card>
        <SectionTitle
          title="ميزانيات التصنيفات"
          action={
            <Button
              label="إضافة"
              variant="ghost"
              icon="add"
              onPress={() => openSheet({ kind: 'category', categoryId: null })}
            />
          }
        />
        {info.categories.length === 0 ? (
          <AppText tone="muted">لا توجد ميزانيات للتصنيفات. أضف واحدة لتتابع الإنفاق بدقة.</AppText>
        ) : (
          info.categories.map((entry) => (
            <Pressable
              key={entry.categoryId}
              accessibilityRole="button"
              accessibilityLabel={`تعديل ميزانية ${entry.name}`}
              onPress={() =>
                openSheet(
                  { kind: 'category', categoryId: entry.categoryId },
                  entry.progress.budgetMinor,
                )
              }
              style={styles.gap}
            >
              <View style={styles.between}>
                <AppText weight="semibold">{`${entry.icon} ${entry.name}`}</AppText>
                <AppText
                  variant="label"
                  tone={entry.progress.status === 'over' ? 'danger' : 'muted'}
                >
                  {`${formatMoney(entry.progress.spentMinor)} / ${formatMoney(entry.progress.budgetMinor)}`}
                </AppText>
              </View>
              <ProgressBar
                ratio={entry.progress.usedBasisPoints / 10000}
                color={colorFor(entry.progress)}
                height={8}
              />
            </Pressable>
          ))
        )}
      </Card>

      {info.spendingWithoutBudget.length > 0 ? (
        <Card tone="muted">
          <SectionTitle title="إنفاق بدون ميزانية" />
          {info.spendingWithoutBudget.map((share) => (
            <View key={share.categoryId} style={styles.between}>
              <AppText variant="label">{`${share.icon} ${share.name}`}</AppText>
              <AppText variant="label" weight="semibold">
                {formatMoney(share.totalMinor)}
              </AppText>
            </View>
          ))}
        </Card>
      ) : null}

      <Card>
        <SectionTitle title="سجل الميزانية" />
        {info.history.every((entry) => entry.budgetMinor === null && entry.spentMinor === 0) ? (
          <AppText tone="muted">سيظهر أداء الفترات السابقة هنا.</AppText>
        ) : (
          info.history.map((entry) => (
            <View key={entry.period.start} style={styles.between}>
              <AppText variant="label">
                {formatPeriodLabel(entry.period.start, entry.period.endExclusive, digits)}
              </AppText>
              <AppText
                variant="label"
                weight="semibold"
                tone={
                  entry.status === 'over'
                    ? 'danger'
                    : entry.status === 'warning'
                      ? 'warning'
                      : 'muted'
                }
              >
                {entry.budgetMinor === null
                  ? `${formatMoney(entry.spentMinor)} · بدون ميزانية`
                  : `${formatMoney(entry.spentMinor)} / ${formatMoney(entry.budgetMinor)}`}
              </AppText>
            </View>
          ))
        )}
      </Card>

      <BottomSheet
        visible={target !== null}
        title={target?.kind === 'overall' ? 'الميزانية الشهرية' : 'ميزانية تصنيف'}
        onClose={() => setTarget(null)}
      >
        {target?.kind === 'category' ? (
          <>
            <AppText variant="label" tone="muted">
              التصنيف
            </AppText>
            <CategoryChips
              categories={
                target.categoryId
                  ? (categories.data ?? []).filter((category) => category.id === target.categoryId)
                  : availableCategories
              }
              selectedId={pickedCategory}
              onSelect={setPickedCategory}
            />
          </>
        ) : null}
        <TextField
          label="المبلغ"
          value={amountText}
          onChangeText={setAmountText}
          keyboardType="decimal-pad"
          placeholder="0"
          error={error}
        />
        <Button label="حفظ" onPress={() => save(false)} loading={saving} />
        <Button
          label="إزالة الميزانية"
          variant="danger"
          onPress={() => save(true)}
          disabled={saving}
        />
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.xs },
  between: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
  },
});
