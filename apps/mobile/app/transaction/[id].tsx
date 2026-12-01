import { Alert, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { ArrowRight, Pencil, Trash2 } from "lucide-react-native";
import { formatArabicDate } from "@mizan/shared";
import { useTheme } from "@/core/theme/ThemeProvider";
import { layout, radius, spacing } from "@/core/theme/tokens";
import { t } from "@/core/i18n/strings";
import { AppText } from "@/components/ui/AppText";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Loading } from "@/components/ui/Loading";
import { ErrorState } from "@/components/ui/ErrorState";
import { AmountText } from "@/components/ui/AmountText";
import { CategoryIcon } from "@/components/categories/CategoryIcon";
import { useDbQuery } from "@/core/hooks/useDbQuery";
import { getDb } from "@/db";
import { deleteTransaction, getTransaction, restoreTransaction } from "@/db/repositories/transactions";
import { notifyDataChanged, useAppStore } from "@/store/appStore";

export default function TransactionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const showToast = useAppStore((s) => s.showToast);
  const txId = typeof id === "string" ? id : "";

  const { data: tx, loading, error, refetch } = useDbQuery(async () => getTransaction(getDb(), txId), [txId]);

  const onDelete = () => {
    Alert.alert(t.transactions.deleteTitle, t.transactions.deleteBody, [
      { text: t.common.cancel, style: "cancel" },
      {
        text: t.common.delete,
        style: "destructive",
        onPress: async () => {
          try {
            await deleteTransaction(getDb(), txId);
            notifyDataChanged();
            router.back();
            // Soft-delete is reversible: offer an undo instead of forcing the
            // user to re-enter the transaction.
            showToast({
              message: t.transactions.deleted,
              actionLabel: t.common.undo,
              onAction: async () => {
                try {
                  await restoreTransaction(getDb(), txId);
                  notifyDataChanged();
                } catch (e) {
                  Alert.alert(t.common.error, e instanceof Error ? e.message : t.errors.generic);
                }
              },
            });
          } catch (e) {
            Alert.alert(t.common.error, e instanceof Error ? e.message : t.errors.generic);
          }
        },
      },
    ]);
  };

  if (loading) return <Loading />;
  if (error || !tx) return <ErrorState message={error?.message ?? t.common.noResults} onRetry={refetch} />;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.bg }]} edges={["top", "bottom"]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.common.back}
          onPress={() => router.back()}
          hitSlop={10}
          style={styles.iconBtn}
        >
          <ArrowRight size={22} color={colors.text} />
        </Pressable>
        <AppText variant="h3">{t.transactions.transactionDetails}</AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.transactions.editTransaction}
          onPress={() => router.push(`/transaction/new?id=${tx.id}&type=${tx.type}`)}
          hitSlop={10}
          style={styles.iconBtn}
        >
          <Pencil size={20} color={colors.text} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <CategoryIcon
            icon={tx.categoryIcon ?? "ellipsis"}
            color={tx.categoryColor ?? colors.textMuted}
            size={64}
          />
          <AmountText
            minor={tx.amountMinor}
            variant="amountXl"
            type={tx.type === "income" || tx.type === "refund" ? "income" : "expense"}
            showSign
            showSymbol
            numberOfLines={1}
            adjustsFontSizeToFit
          />
          <AppText variant="bodyMedium" color="textSecondary">{tx.categoryName ?? "—"}</AppText>
        </View>

        <Card style={styles.details}>
          {[
            [t.transactions.date, formatArabicDate(tx.occurredOn)],
            [t.transactions.category, tx.categoryName ?? "—"],
            [t.transactions.account, tx.accountName],
            [t.transactions.note, tx.note || "—"],
          ].map(([label, value], index, rows) => (
            <View
              key={label}
              style={[
                styles.detailRow,
                { borderBottomColor: colors.border },
                index === rows.length - 1 && styles.detailRowLast,
              ]}
            >
              <AppText variant="bodySm" color="textMuted">{label}</AppText>
              <AppText variant="bodyMedium" style={styles.detailValue}>{value}</AppText>
            </View>
          ))}
        </Card>

        <Button
          label={t.common.delete}
          onPress={onDelete}
          variant="danger"
          fullWidth
          icon={<Trash2 size={18} color={colors.onPrimary} />}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconBtn: { width: layout.minTouch, height: layout.minTouch, alignItems: "center", justifyContent: "center" },
  content: {
    padding: spacing.lg,
    gap: spacing.xl,
    width: "100%",
    maxWidth: layout.maxContentWidth,
    alignSelf: "center",
  },
  hero: { alignItems: "center", gap: spacing.sm, paddingVertical: spacing.lg },
  details: { padding: 0, overflow: "hidden", borderRadius: radius.lg },
  detailRow: {
    flexDirection: "row-reverse",
    justifyContent: "space-between",
    alignItems: "center",
    padding: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: spacing.md,
  },
  detailRowLast: { borderBottomWidth: 0 },
  detailValue: { flexShrink: 1, textAlign: "left" },
});
