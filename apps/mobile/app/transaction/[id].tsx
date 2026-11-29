import { useLocalSearchParams, useRouter } from 'expo-router';
import { Alert, StyleSheet, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { Button } from '../../src/components/Controls';
import { ErrorState, LoadingState } from '../../src/components/Feedback';
import { Card, Screen } from '../../src/components/Layout';
import { useAppQuery, useRefreshAll } from '../../src/hooks/useAppQuery';
import { useMoney } from '../../src/hooks/useMoney';
import { describeError } from '../../src/logic/errorMessages';
import { formatDateLabel } from '../../src/logic/labels';
import { useApp } from '../../src/providers/AppProvider';
import { spacing } from '../../src/theme/tokens';

export default function TransactionDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { data, settings } = useApp();
  const formatMoney = useMoney();
  const refreshAll = useRefreshAll();
  const query = useAppQuery(['transaction', id], (layer) => layer.transactions.getById(String(id)));

  if (query.isLoading) {
    return (
      <Screen title="تفاصيل المعاملة" showBack scroll={false}>
        <LoadingState />
      </Screen>
    );
  }
  const item = query.data;
  if (query.isError || !item) {
    return (
      <Screen title="تفاصيل المعاملة" showBack>
        <ErrorState message="هذه المعاملة غير موجودة أو تم حذفها." onRetry={() => router.back()} />
      </Screen>
    );
  }

  const isTransfer = item.kind === 'transfer';
  const tone = item.kind === 'income' ? 'income' : item.kind === 'expense' ? 'expense' : 'text';
  const kindLabel = { income: 'دخل', expense: 'مصروف', transfer: 'تحويل' }[item.kind];

  function confirmDelete() {
    Alert.alert('حذف المعاملة', 'سيتم تحديث الأرصدة والتقارير. هل تريد المتابعة؟', [
      { text: 'إلغاء', style: 'cancel' },
      {
        text: 'حذف',
        style: 'destructive',
        onPress: async () => {
          try {
            await data.transactions.remove(item!.id);
            await refreshAll();
            router.back();
          } catch (caught) {
            Alert.alert('تعذر الحذف', describeError(caught));
          }
        },
      },
    ]);
  }

  return (
    <Screen title="تفاصيل المعاملة" showBack>
      <Card style={styles.center}>
        <AppText variant="caption" tone="muted">
          {kindLabel}
        </AppText>
        <AppText variant="display" tone={tone}>
          {formatMoney(item.amountMinor, { currency: item.currency })}
        </AppText>
      </Card>

      <Card>
        <DetailRow
          label={isTransfer ? 'من حساب' : 'التصنيف'}
          value={
            isTransfer ? item.accountName : `${item.categoryIcon ?? ''} ${item.categoryName ?? ''}`
          }
        />
        {isTransfer ? (
          <DetailRow label="إلى حساب" value={item.transferAccountName ?? ''} />
        ) : (
          <DetailRow label="الحساب" value={item.accountName} />
        )}
        <DetailRow label="التاريخ" value={formatDateLabel(item.occurredOn, settings.digits)} />
        {item.note ? <DetailRow label="ملاحظة" value={item.note} /> : null}
      </Card>

      <View style={styles.actions}>
        <Button
          label="تعديل"
          icon="create-outline"
          onPress={() => router.push({ pathname: '/add', params: { id: item.id } })}
        />
        <Button label="حذف" icon="trash-outline" variant="danger" onPress={confirmDelete} />
      </View>
    </Screen>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <AppText tone="muted" variant="label">
        {label}
      </AppText>
      <AppText weight="semibold" style={styles.detailValue}>
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center' },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.lg },
  detailValue: { flexShrink: 1, textAlign: 'right' },
  actions: { gap: spacing.md },
});
