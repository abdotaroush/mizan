import { useMemo, useState } from "react";
import { FlatList, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Search } from "lucide-react-native";
import { currentPeriod, formatArabicDate, localISODate } from "@mizan/shared";
import { useTheme } from "@/core/theme/ThemeProvider";
import { layout, radius, spacing } from "@/core/theme/tokens";
import { t } from "@/core/i18n/strings";
import { AppText } from "@/components/ui/AppText";
import { TextField } from "@/components/ui/TextField";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Loading } from "@/components/ui/Loading";
import { AmountText } from "@/components/ui/AmountText";
import { TransactionRow } from "@/components/transactions/TransactionRow";
import { useDbQuery } from "@/core/hooks/useDbQuery";
import { useDebouncedValue } from "@/core/hooks/useDebouncedValue";
import { useAppStore } from "@/store/appStore";
import { getDb } from "@/db";
import { listTransactions } from "@/db/repositories/transactions";
import type { TransactionListItem } from "@/db/types";

type Filter = "all" | "expense" | "income";
type PeriodFilter = "thisMonth" | "all";

export default function HistoryScreen() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= layout.tabletBreakpoint;
  const settings = useAppStore((s) => s.settings);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>("thisMonth");
  const debouncedSearch = useDebouncedValue(search, 220);

  const period = useMemo(() => currentPeriod(localISODate(), settings.monthStartDay), [settings.monthStartDay]);

  const { data, loading } = useDbQuery(async () => {
    return listTransactions(getDb(), {
      search: debouncedSearch.trim() || undefined,
      types: filter === "all" ? undefined : [filter],
      // History shows the active currency only, matching the dashboard and
      // reports. Otherwise old-currency rows are labelled with the new symbol.
      currency: settings.currency,
      from: periodFilter === "thisMonth" ? period.start : undefined,
      to: periodFilter === "thisMonth" ? period.end : undefined,
      limit: 300,
      order: "date_desc",
    });
  }, [debouncedSearch, filter, periodFilter, period.start, period.end, settings.currency]);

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
      if (filter === "income") return tx.type === "income" ? sum + tx.amountMinor : sum;
      if (tx.type === "expense") return sum + tx.amountMinor;
      if (tx.type === "refund") return sum - tx.amountMinor;
      return sum;
    }, 0);
  }, [data, filter]);
  const totalType = filter === "income" ? "income" : "expense";

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.bg }]} edges={["top", "left", "right"]}>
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
          <AppText variant="caption" color="textMuted">{t.history.sumLabel}</AppText>
          <AmountText
            minor={Math.abs(visibleTotal)}
            variant="amountSm"
            type={totalType}
            numberOfLines={1}
          />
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
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { padding: spacing.lg, gap: spacing.md },
  filters: { flexDirection: "row-reverse", gap: spacing.sm, flexWrap: "wrap", alignItems: "center" },
  filterChip: {
    minHeight: layout.minTouch,
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  list: { padding: spacing.lg, paddingTop: 0, gap: spacing.lg, paddingBottom: spacing.huge },
  wideContent: { maxWidth: layout.maxContentWidth, width: "100%", alignSelf: "center" },
  group: { gap: spacing.sm },
  dateLabel: { textAlign: "right", paddingHorizontal: spacing.xs },
});
