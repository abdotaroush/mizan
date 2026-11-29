import { parseAmount } from '@mizan/shared';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../src/components/AppText';
import { Button, Chip, TextField } from '../src/components/Controls';
import { EmptyState, ErrorState, LoadingState } from '../src/components/Feedback';
import { Card, Screen } from '../src/components/Layout';
import { BottomSheet } from '../src/components/Sheet';
import type { AccountKind, AccountWithBalance } from '../src/data/types';
import { useAppQuery, useRefreshAll } from '../src/hooks/useAppQuery';
import { useMoney } from '../src/hooks/useMoney';
import { describeError } from '../src/logic/errorMessages';
import { ACCOUNT_KIND_LABELS } from '../src/logic/labels';
import { useApp } from '../src/providers/AppProvider';
import { spacing } from '../src/theme/tokens';

interface Draft {
  id: string | null;
  name: string;
  kind: AccountKind;
  openingText: string;
}

export default function AccountsScreen() {
  const { data, settings } = useApp();
  const formatMoney = useMoney();
  const refreshAll = useRefreshAll();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const query = useAppQuery(['accounts'], (layer) => layer.accounts.listWithBalances());

  function openNew() {
    setDraft({ id: null, name: '', kind: 'cash', openingText: '' });
    setError(null);
  }

  function openEdit(account: AccountWithBalance) {
    const opening = formatMoney(Math.abs(account.openingBalanceMinor), {
      currency: account.currency,
      unit: 'none',
    }).replace(/[,٬]/g, '');
    setDraft({
      id: account.id,
      name: account.name,
      kind: account.kind,
      openingText:
        account.openingBalanceMinor === 0
          ? ''
          : `${account.openingBalanceMinor < 0 ? '-' : ''}${opening}`,
    });
    setError(null);
  }

  async function save() {
    if (!draft) return;
    setSaving(true);
    setError(null);
    try {
      const negative = draft.openingText.trim().startsWith('-');
      const magnitude = draft.openingText.trim().replace(/^-/, '');
      const parsed = magnitude
        ? parseAmount(magnitude, settings.mainCurrency, { allowZero: true })
        : 0;
      const openingBalanceMinor = negative ? -parsed : parsed;
      if (draft.id)
        await data.accounts.update(draft.id, {
          name: draft.name,
          kind: draft.kind,
          openingBalanceMinor,
        });
      else
        await data.accounts.create({
          name: draft.name,
          kind: draft.kind,
          currency: settings.mainCurrency,
          openingBalanceMinor,
        });
      await refreshAll();
      setDraft(null);
    } catch (caught) {
      setError(describeError(caught));
    }
    setSaving(false);
  }

  function confirmRemove() {
    if (!draft?.id) return;
    const id = draft.id;
    Alert.alert('حذف الحساب', 'يمكن حذف الحساب فقط إذا لم تكن عليه معاملات.', [
      { text: 'إلغاء', style: 'cancel' },
      {
        text: 'حذف',
        style: 'destructive',
        onPress: async () => {
          try {
            await data.accounts.remove(id);
            await refreshAll();
            setDraft(null);
          } catch (caught) {
            setError(describeError(caught));
          }
        },
      },
    ]);
  }

  return (
    <Screen
      title="الحسابات"
      showBack
      right={<Button label="جديد" variant="ghost" icon="add" onPress={openNew} />}
    >
      {query.isLoading ? (
        <LoadingState />
      ) : query.isError ? (
        <ErrorState message="تعذر تحميل الحسابات." onRetry={() => query.refetch()} />
      ) : (query.data ?? []).length === 0 ? (
        <EmptyState
          icon="wallet-outline"
          title="لا توجد حسابات"
          actionLabel="أضف حسابًا"
          onAction={openNew}
        />
      ) : (
        <Card>
          {(query.data ?? []).map((account) => (
            <Pressable
              key={account.id}
              accessibilityRole="button"
              accessibilityLabel={`تعديل ${account.name}`}
              onPress={() => openEdit(account)}
              style={styles.row}
            >
              <View style={styles.flex}>
                <AppText weight="semibold">{account.name}</AppText>
                <AppText variant="caption" tone="muted">
                  {ACCOUNT_KIND_LABELS[account.kind]}
                </AppText>
              </View>
              <AppText weight="bold" tone={account.balanceMinor < 0 ? 'expense' : 'text'}>
                {formatMoney(account.balanceMinor, { currency: account.currency })}
              </AppText>
            </Pressable>
          ))}
        </Card>
      )}

      <BottomSheet
        visible={draft !== null}
        title={draft?.id ? 'تعديل حساب' : 'حساب جديد'}
        onClose={() => setDraft(null)}
      >
        {draft ? (
          <>
            <TextField
              label="اسم الحساب"
              value={draft.name}
              onChangeText={(name) => setDraft({ ...draft, name })}
              maxLength={40}
            />
            <View style={styles.wrap}>
              {(Object.keys(ACCOUNT_KIND_LABELS) as AccountKind[]).map((kind) => (
                <Chip
                  key={kind}
                  label={ACCOUNT_KIND_LABELS[kind]}
                  selected={draft.kind === kind}
                  onPress={() => setDraft({ ...draft, kind })}
                />
              ))}
            </View>
            <TextField
              label="الرصيد الافتتاحي"
              value={draft.openingText}
              onChangeText={(openingText) => setDraft({ ...draft, openingText })}
              keyboardType="numbers-and-punctuation"
              placeholder="0"
              error={error}
            />
            <AppText variant="caption" tone="muted">
              {`العملة: ${settings.mainCurrency}. الرصيد الحالي = الافتتاحي + الدخل − المصروف ± التحويلات.`}
            </AppText>
            <Button label="حفظ" onPress={save} loading={saving} />
            {draft.id ? (
              <Button label="حذف الحساب" variant="danger" onPress={confirmRemove} />
            ) : null}
          </>
        ) : null}
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
