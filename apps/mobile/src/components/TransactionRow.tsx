import { Pressable, StyleSheet, View } from 'react-native';
import { useMoney } from '../hooks/useMoney';
import type { TransactionListItem } from '../data/types';
import { radius, spacing } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { AppText } from './AppText';
import { Icon } from './Icon';

export function TransactionRow({
  item,
  onPress,
}: {
  item: TransactionListItem;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const formatMoney = useMoney();
  const isTransfer = item.kind === 'transfer';
  const title = isTransfer ? 'تحويل' : (item.categoryName ?? 'بدون تصنيف');
  const subtitle = isTransfer
    ? `${item.accountName} ← ${item.transferAccountName ?? ''}`
    : item.note || item.accountName;
  const amount = formatMoney(item.amountMinor, { currency: item.currency });
  const prefix = item.kind === 'income' ? '+ ' : item.kind === 'expense' ? '- ' : '';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title} ${amount}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <View style={[styles.icon, { backgroundColor: `${item.categoryColor ?? colors.primary}26` }]}>
        {isTransfer ? (
          <Icon name="swap-horizontal" color={colors.primary} />
        ) : (
          <AppText variant="heading">{item.categoryIcon ?? '📦'}</AppText>
        )}
      </View>
      <View style={styles.texts}>
        <AppText weight="semibold" numberOfLines={1}>
          {title}
        </AppText>
        <AppText variant="caption" tone="muted" numberOfLines={1}>
          {subtitle}
        </AppText>
      </View>
      <AppText
        weight="bold"
        tone={item.kind === 'income' ? 'income' : item.kind === 'expense' ? 'expense' : 'text'}
      >
        {`${prefix}${amount}`}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: { flex: 1 },
});
