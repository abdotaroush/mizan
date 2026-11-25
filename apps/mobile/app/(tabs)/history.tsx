import { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { Search } from "lucide-react-native";
import { currentPeriod, formatArabicDate, localISODate } from "@mizan/shared";
import { useTheme } from "@/core/theme/ThemeProvider";
import { radius, spacing } from "@/core/theme/tokens";
import { t } from "@/core/i18n/strings";
import { AppText } from "@/components/ui/AppText";
import { TextField } from "@/components/ui/TextField";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Loading } from "@/components/ui/Loading";
import { AmountText } from "@/components/ui/AmountText";
import { TransactionRow } from "@/components/transactions/TransactionRow";
import { useDbQuery } from "@/core/hooks/useDbQuery";
import { useAppStore } from "@/store/appStore";
import { getDb } from "@/db";
import { listTransactions } from "@/db/repositories/transactions";
import type { TransactionListItem } from "@/db/types";

type Filter = "all" | "expense" | "income";
type PeriodFilter = "thisMonth" | "all";

export default function HistoryScreen() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 768;
  const settings = useAppStore((s) => s.settings);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>("thisMonth");

  const period = useMemo(() => currentPeriod(localISODate(), settings.monthStartDay), [settings.monthStartDay]);

  const { data, loading } = useDbQuery(async () => {
    return listTransactions(getDb(), {
      search: search.trim() || undefined,
      types: filter === "all" ? undefined : [filter],
      from: periodFilter === "thisMonth" ? period.start : undefined,
      to: periodFilter === "thisMonth" ? period.end : undefined,
      limit: 300,
      order: "date_desc",
    });
  }, [search, filter, periodFilter, period.start, period.end]);

  const grouped = useMemo(() => {
    const items = data ?? [];
    const map = new Map<string, TransactionListItem[]>();
    for (const item of items) {
      const arr = map.get(item.occurredOn) ?? [];
      arr.push(item);
      map.set(item.occurredOn, arr);
    }
    return [...map.entries()];
  }, [data]);

  const visibleTotal = useMemo(() => {
    return (data ?? []).reduce((sum, tx) => {
      if (tx.type === "expense") return sum + tx.amountMinor;
      if (tx.type === "refund") return sum - tx.amountMinor;
      return sum;
    }, 0);
  }, [data]);

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <View style={[styles.header, wide && styles.wideContent]}>
        <AppText variant="h1">{t.history.title}</AppText>
        <TextField
          value={search}
          onChangeText={setSearch}
          placeholder={t.history.searchPlaceholder}
          style={{ backgroundColor: colors.surface }}
        />
        <View style={styles.filters}>
          {([
            ["all", t.common.all],
            ["expense", t.transactions.expense],
            ["income", t.transactions.income],
          ] as const).map(([value, label]) => {
            const active = filter === value;
            return (
              <Pressable key={value} onPress={() => setFilter(value)} style={[styles.filterChip, { backgroundColor: active ? colors.primary : colors.surface, borderColor: active ? colors.primary : colors.border }]}>
                <AppText variant="label" style={{ color: active ? colors.onPrimary : colors.textSecondary }}>{label}</AppText>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.filters}>
          {([
            ["thisMonth", t.history.periodThisMonth],
            ["all", t.history.periodAll],
          ] as const).map(([value, label]) => {
            const active = periodFilter === value;
            return (
              <Pressable key={value} onPress={() => setPeriodFilter(value)} style={[styles.filterChip, { backgroundColor: active ? colors.primarySoft : colors.surface, borderColor: active ? colors.primary : colors.border }]}>
                <AppText variant="label" style={{ color: active ? colors.primary : colors.textSecondary }}>{label}</AppText>
              </Pressable>
            );
          })}
          <View style={{ flex: 1 }} />
          <AmountText minor={Math.max(0, visibleTotal)} variant="amountSm" type="expense" />
        </View>
      </View>

      {loading && !data ? (
        <Loading />
      ) : (data ?? []).length === 0 ? (
        <EmptyState
          icon={<Search size={28} color={colors.primary} />}
          title={search || filter !== "all" ? t.history.emptyFiltered : t.history.emptyTitle}
          message={search || filter !== "all" ? t.history.emptyFilteredBody : t.history.emptyBody}
        />
      ) : (
        <FlatList
          data={grouped}
          keyExtractor={([date]) => date}
          contentContainerStyle={[styles.list, wide && styles.wideContent]}
          renderItem={({ item: [date, items] }) => (
            <View style={styles.group}>
              <AppText variant="label" color="textMuted" style={styles.dateLabel}>
                {formatArabicDate(date)}
              </AppText>
              <Card padded={false} style={{ paddingHorizontal: spacing.xs }}>
                {items.map((tx) => (
                  <TransactionRow key={tx.id} item={tx} onPress={() => router.push(`/transaction/${tx.id}`)} />
                ))}
              </Card>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { padding: spacing.lg, paddingTop: spacing.xxxl + spacing.lg, gap: spacing.md },
  filters: { flexDirection: "row-reverse", gap: spacing.sm, flexWrap: "wrap", alignItems: "center" },
  filterChip: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.pill, borderWidth: 1 },
  list: { padding: spacing.lg, paddingTop: 0, gap: spacing.lg, paddingBottom: spacing.huge },
  wideContent: { maxWidth: 760, width: "100%", alignSelf: "center" },
  group: { gap: spacing.sm },
  dateLabel: { textAlign: "right", paddingHorizontal: spacing.xs },
});
