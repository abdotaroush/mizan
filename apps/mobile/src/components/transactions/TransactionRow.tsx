import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "@/core/theme/ThemeProvider";
import { radius, spacing } from "@/core/theme/tokens";
import { AppText } from "@/components/ui/AppText";
import { AmountText } from "@/components/ui/AmountText";
import { CategoryIcon } from "@/components/categories/CategoryIcon";
import type { TransactionListItem } from "@/db/types";
import { formatArabicDate } from "@mizan/shared";

interface Props {
  item: TransactionListItem;
  onPress: () => void;
  showDate?: boolean;
}

export function TransactionRow({ item, onPress, showDate = false }: Props) {
  const { colors } = useTheme();
  const isExpense = item.type === "expense" || item.type === "refund";
  const signType = item.type === "income" || item.type === "refund" ? "income" : "expense";

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surfaceMuted }]}
    >
      <CategoryIcon
        icon={item.categoryIcon ?? "ellipsis"}
        color={item.categoryColor ?? colors.textMuted}
        size={40}
      />
      <View style={styles.mid}>
        <AppText variant="bodyMedium" numberOfLines={1}>
          {item.categoryName ?? item.note ?? "—"}
        </AppText>
        <AppText variant="caption" color="textMuted" numberOfLines={1}>
          {showDate ? formatArabicDate(item.occurredOn, { year: false }) : item.note ?? item.accountName}
        </AppText>
      </View>
      <View style={styles.amount}>
        <AmountText
          minor={item.amountMinor}
          variant="amountSm"
          type={signType}
          showSign
          showSymbol
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row-reverse",
    alignItems: "center",
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
    gap: spacing.md,
    borderRadius: radius.sm,
  },
  mid: { flex: 1, alignItems: "flex-end", gap: 2 },
  amount: { alignItems: "flex-start" },
});
