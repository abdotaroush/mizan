import { getCurrency, localDateFromDate, parseAmount } from '@mizan/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AppText } from '../src/components/AppText';
import { Button, SegmentedControl } from '../src/components/Controls';
import { DatePickerSheet } from '../src/components/DatePickerSheet';
import { ErrorState, LoadingState } from '../src/components/Feedback';
import { Icon } from '../src/components/Icon';
import { Screen } from '../src/components/Layout';
import { AccountChips, CategoryChips } from '../src/components/Pickers';
import { Keypad } from '../src/components/Keypad';
import type { Account, Category, TransactionKind } from '../src/data/types';
import { useAppQuery, useRefreshAll } from '../src/hooks/useAppQuery';
import { applyKey, displayAmountEntry, entryFromAmountText } from '../src/logic/amountEntry';
import type { KeypadKey } from '../src/logic/amountEntry';
import { describeError } from '../src/logic/errorMessages';
import { formatDateLabel } from '../src/logic/labels';
import { formatAmount } from '@mizan/shared';
import { useApp } from '../src/providers/AppProvider';
import { useTheme } from '../src/theme/ThemeProvider';
import { fontSizes, fonts, radius, spacing } from '../src/theme/tokens';

const KIND_OPTIONS: { value: TransactionKind; label: string }[] = [
  { value: 'expense', label: 'مصروف' },
  { value: 'income', label: 'دخل' },
  { value: 'transfer', label: 'تحويل' },
];

interface FormOptions {
  accounts: Account[];
  categories: Category[];
  defaults: { expense: string | null; income: string | null; accountId: string | null };
  existing: Awaited<ReturnType<ReturnType<typeof useApp>['data']['transactions']['getById']>>;
}

export default function AddTransactionScreen() {
  const params = useLocalSearchParams<{ kind?: string; id?: string }>();
  const editingId = typeof params.id === 'string' ? params.id : null;

  const options = useAppQuery(['add-options', editingId], async (data): Promise<FormOptions> => {
    const [accounts, categories, lastExpense, lastIncome, lastAny, existing] = await Promise.all([
      data.accounts.list(),
      data.categories.list(),
      data.transactions.list({ kind: 'expense', limit: 1 }),
      data.transactions.list({ kind: 'income', limit: 1 }),
      data.transactions.list({ limit: 1 }),
      editingId ? data.transactions.getById(editingId) : Promise.resolve(null),
    ]);
    return {
      accounts,
      categories,
      defaults: {
        expense: lastExpense[0]?.categoryId ?? null,
        income: lastIncome[0]?.categoryId ?? null,
        accountId: lastAny[0]?.accountId ?? null,
      },
      existing,
    };
  });

  if (options.isLoading) {
    return (
      <Screen title="معاملة" showBack scroll={false} edges={['top', 'bottom']}>
        <LoadingState />
      </Screen>
    );
  }
  if (options.isError || !options.data || (editingId && !options.data.existing)) {
    return (
      <Screen title="معاملة" showBack edges={['top', 'bottom']}>
        <ErrorState message="تعذر العثور على المعاملة." onRetry={() => options.refetch()} />
      </Screen>
    );
  }

  const initialKind: TransactionKind =
    params.kind === 'income' || params.kind === 'transfer' ? params.kind : 'expense';
  return <TransactionForm options={options.data} editingId={editingId} initialKind={initialKind} />;
}

function TransactionForm({
  options,
  editingId,
  initialKind,
}: {
  options: FormOptions;
  editingId: string | null;
  initialKind: TransactionKind;
}) {
  const router = useRouter();
  const { data, settings } = useApp();
  const { colors } = useTheme();
  const refreshAll = useRefreshAll();
  const today = localDateFromDate(new Date());
  const existing = options.existing;

  const firstAccountId = options.accounts[0]?.id ?? null;
  const [kind, setKind] = useState<TransactionKind>(existing?.kind ?? initialKind);
  const [accountId, setAccountId] = useState<string | null>(
    existing?.accountId ?? options.defaults.accountId ?? firstAccountId,
  );
  const [transferAccountId, setTransferAccountId] = useState<string | null>(
    existing?.transferAccountId ?? null,
  );
  const [categoryId, setCategoryId] = useState<string | null>(existing?.categoryId ?? null);
  const [date, setDate] = useState(existing?.occurredOn ?? today);
  const [note, setNote] = useState(existing?.note ?? '');
  const [entry, setEntry] = useState(
    existing
      ? entryFromAmountText(
          formatAmount(existing.amountMinor, existing.currency, { grouping: false }),
        )
      : '',
  );
  const [dateOpen, setDateOpen] = useState(false);
  const [noteFocused, setNoteFocused] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const account = options.accounts.find((candidate) => candidate.id === accountId) ?? null;
  const currency = account?.currency ?? settings.mainCurrency;
  const kindCategories = useMemo(
    () => options.categories.filter((category) => category.kind === kind),
    [options.categories, kind],
  );

  useEffect(() => {
    if (kind === 'transfer') return;
    const keepsOriginalCategory =
      existing !== null && existing.kind === kind && existing.categoryId === categoryId;
    const stillValid =
      keepsOriginalCategory || kindCategories.some((category) => category.id === categoryId);
    if (stillValid) return;
    const preferred = kind === 'expense' ? options.defaults.expense : options.defaults.income;
    const fallback =
      kindCategories.find((category) => category.id === preferred) ?? kindCategories[0];
    setCategoryId(fallback?.id ?? null);
  }, [kind, kindCategories, categoryId, options.defaults, existing]);

  const transferTargets = options.accounts.filter(
    (candidate) => candidate.id !== accountId && candidate.currency === currency,
  );
  useEffect(() => {
    if (kind !== 'transfer') return;
    if (!transferTargets.some((candidate) => candidate.id === transferAccountId)) {
      setTransferAccountId(transferTargets[0]?.id ?? null);
    }
  }, [kind, transferTargets, transferAccountId]);

  const maxDecimals = getCurrency(currency).exponent;
  const typedAmount = entry !== '' && Number(entry) > 0;
  const canSave =
    typedAmount && !!accountId && (kind === 'transfer' ? !!transferAccountId : !!categoryId);

  async function save() {
    if (!accountId) return;
    setError(null);
    setSaving(true);
    try {
      const amountMinor = parseAmount(entry, currency);
      const input = {
        kind,
        amountMinor,
        accountId,
        transferAccountId: kind === 'transfer' ? transferAccountId : null,
        categoryId: kind === 'transfer' ? null : categoryId,
        occurredOn: date,
        note,
      };
      if (editingId) await data.transactions.update(editingId, input);
      else await data.transactions.create(input);
      await refreshAll();
      router.back();
    } catch (caught) {
      setError(describeError(caught));
      setSaving(false);
    }
  }

  const keypad = noteFocused ? null : (
    <View style={styles.footer}>
      {error ? (
        <AppText tone="danger" variant="label" accessibilityLiveRegion="assertive">
          {error}
        </AppText>
      ) : null}
      <Keypad
        digitStyle={settings.digits}
        allowDecimal={maxDecimals > 0}
        onKey={(key: KeypadKey) => setEntry((current) => applyKey(current, key, currency))}
      />
      <Button
        label={editingId ? 'حفظ التعديلات' : 'حفظ'}
        onPress={save}
        loading={saving}
        disabled={!canSave}
      />
    </View>
  );

  return (
    <Screen
      title={editingId ? 'تعديل معاملة' : 'معاملة جديدة'}
      showBack
      edges={['top', 'bottom']}
      footer={keypad}
      contentStyle={styles.content}
    >
      <SegmentedControl options={KIND_OPTIONS} value={kind} onChange={setKind} />

      <View style={styles.amountBox} accessibilityLiveRegion="polite">
        <AppText
          variant="display"
          tone={kind === 'income' ? 'income' : kind === 'expense' ? 'expense' : 'text'}
          style={styles.amountText}
          adjustsFontSizeToFit
          numberOfLines={1}
        >
          {displayAmountEntry(entry, settings.digits)}
        </AppText>
        <AppText tone="muted">{getCurrency(currency).nameAr}</AppText>
      </View>

      {kind === 'transfer' ? (
        <>
          <AppText variant="label" tone="muted">
            من حساب
          </AppText>
          <AccountChips
            accounts={options.accounts}
            selectedId={accountId}
            onSelect={setAccountId}
          />
          <AppText variant="label" tone="muted">
            إلى حساب
          </AppText>
          {transferTargets.length === 0 ? (
            <AppText tone="warning" variant="label">
              تحتاج حسابًا ثانيًا بنفس العملة. أضفه من الإعدادات ← الحسابات.
            </AppText>
          ) : (
            <AccountChips
              accounts={transferTargets}
              selectedId={transferAccountId}
              onSelect={setTransferAccountId}
            />
          )}
        </>
      ) : (
        <>
          <CategoryChips
            categories={kindCategories}
            selectedId={categoryId}
            onSelect={setCategoryId}
          />
          {options.accounts.length > 1 ? (
            <AccountChips
              accounts={options.accounts}
              selectedId={accountId}
              onSelect={setAccountId}
            />
          ) : null}
        </>
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="تغيير التاريخ"
        onPress={() => setDateOpen(true)}
        style={[styles.dateButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
      >
        <Icon name="calendar-outline" color={colors.primary} />
        <AppText weight="semibold">
          {date === today ? 'اليوم' : formatDateLabel(date, settings.digits)}
        </AppText>
      </Pressable>

      <TextInput
        accessibilityLabel="ملاحظة"
        value={note}
        onChangeText={setNote}
        onFocus={() => setNoteFocused(true)}
        onBlur={() => setNoteFocused(false)}
        placeholder="ملاحظة (اختياري)"
        placeholderTextColor={colors.textMuted}
        maxLength={500}
        style={[
          styles.noteInput,
          { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text },
        ]}
      />

      <DatePickerSheet
        visible={dateOpen}
        value={date}
        today={today}
        digitStyle={settings.digits}
        onSelect={(selected) => {
          setDate(selected);
          setDateOpen(false);
        }}
        onClose={() => setDateOpen(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.md, paddingBottom: spacing.lg },
  amountBox: { alignItems: 'center', paddingVertical: spacing.md },
  amountText: { maxWidth: '100%' },
  dateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'flex-start',
    minHeight: 44,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  noteInput: {
    minHeight: 50,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontFamily: fonts.regular,
    fontSize: fontSizes.body,
    textAlign: 'auto',
  },
  footer: { padding: spacing.lg, gap: spacing.md },
});
