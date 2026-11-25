import { Alert, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { ArrowRight, Pencil, Trash2 } from "lucide-react-native";
import { useTheme } from "@/core/theme/ThemeProvider";
import { radius, spacing } from "@/core/theme/tokens";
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
import { notifyDataChanged } from "@/store/appStore";
import { formatArabicDate } from "@mizan/shared";
import { Pressable } from "react-native";

export default function TransactionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 768;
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
          } catch (e) {
            Alert.alert(t.common.error, e instanceof Error ? e.message : t.errors.generic);
          }
        },
      },
    ]);
  };

  if (loading) return <Loading />;
  if (error || !tx) return <ErrorState message={error?.message ?? t.common.noResults} onRetry={refetch} />;

  const typeColor = tx.type === "income" || tx.type === "refund" ? colors.income : colors.expense;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.bg }]} edges={["top", "bottom"]}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}>
        <Pressable onPress={() => router.back()} hitSlop={10} style={styles.iconBtn}>
          <ArrowRight size={22} color={colors.text} />
        </Pressable>
        <AppText variant="h3">{t.transactions.transactionDetails}</AppText>
        <Pressable onPress={() => router.push(`/transaction/new?id=${tx.id}&type=${tx.type}`)} hitSlop={10} style={styles.iconBtn}>
          <Pencil size={20} color={colors.text} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={[styles.content, wide && styles.wideContent]}>
        <View style={styles.hero}>
          <CategoryIcon icon={tx.categoryIcon ?? "ellipsis"} color={tx.categoryColor ?? colors.textMuted} size={64} />
          <AmountText
            minor={tx.amountMinor}
            variant="amountXl"
            type={tx.type === "income" || tx.type === "refund" ? "income" : "expense"}
            showSign
            showSymbol
          />
          <AppText variant="bodyMedium" color="textSecondary">{tx.categoryName ?? "—"}</AppText>
        </View>

        <Card style={styles.details}>
          {[
            [t.transactions.date, formatArabicDate(tx.occurredOn)],
            [t.transactions.category, tx.categoryName ?? "—"],
            [t.transactions.account, tx.accountName],
            [t.transactions.note, tx.note || "—"],
          ].map(([label, value]) => (
            <View key={label} style={[styles.detailRow, { borderBottomColor: colors.border }]}>
              <AppText variant="bodySm" color="textMuted">{label}</AppText>
              <AppText variant="bodyMedium" style={styles.detailValue}>{value}</AppText>
            </View>
          ))}
        </Card>

        <Button label={t.common.delete} onPress={onDelete} variant="danger" fullWidth />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: 1 },
  iconBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  content: { padding: spacing.lg, gap: spacing.xl },
  wideContent: { maxWidth: 760, width: "100%", alignSelf: "center" },
  hero: { alignItems: "center", gap: spacing.sm, paddingVertical: spacing.lg },
  details: { padding: 0, overflow: "hidden" },
  detailRow: { flexDirection: "row-reverse", justifyContent: "space-between", padding: spacing.lg, borderBottomWidth: StyleSheet.hairlineWidth, gap: spacing.md },
  detailValue: { flex: 1, textAlign: "left" },
});
