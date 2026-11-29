import { getBudgetPeriod, getPreviousPeriod, localDateFromDate } from '@mizan/shared';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, SectionList, StyleSheet, TextInput, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { Button, Chip, FloatingButton } from '../../src/components/Controls';
import { EmptyState, ErrorState, LoadingState } from '../../src/components/Feedback';
import { Icon } from '../../src/components/Icon';
import { Header } from '../../src/components/Layout';
import { BottomSheet } from '../../src/components/Sheet';
import { TransactionRow } from '../../src/components/TransactionRow';
import type { TransactionKind, TransactionListItem, TransactionSort } from '../../src/data/types';
import { useAppQuery } from '../../src/hooks/useAppQuery';
import { formatDayHeading } from '../../src/logic/labels';
import { useAppSettings } from '../../src/providers/AppProvider';
import { useTheme } from '../../src/theme/ThemeProvider';
import { fontSizes, fonts, radius, spacing } from '../../src/theme/tokens';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CategoryChips, AccountChips } from '../../src/components/Pickers';

type KindFilter = 'all' | TransactionKind;
type PeriodFilter = 'current' | 'previous' | 'all';

const PAGE_SIZE = 100;
const KIND_OPTIONS: { value: KindFilter; label: string }[] = [
  { value: 'all', label: 'الكل' },
  { value: 'expense', label: 'مصروف' },
  { value: 'income', label: 'دخل' },
  { value: 'transfer', label: 'تحويل' },
];
const PERIOD_OPTIONS: { value: PeriodFilter; label: string }[] = [
  { value: 'current', label: 'هذه الفترة' },
  { value: 'previous', label: 'الفترة السابقة' },
  { value: 'all', label: 'كل الوقت' },
];
const SORT_OPTIONS: { value: TransactionSort; label: string }[] = [
  { value: 'newest', label: 'الأحدث' },
  { value: 'oldest', label: 'الأقدم' },
  { value: 'highest', label: 'الأعلى مبلغًا' },
  { value: 'lowest', label: 'الأقل مبلغًا' },
];

export default function HistoryScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const settings = useAppSettings();
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState<KindFilter>('all');
  const [period, setPeriod] = useState<PeriodFilter>('current');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [sort, setSort] = useState<TransactionSort>('newest');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [sheetOpen, setSheetOpen] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchText), 250);
    return () => clearTimeout(timer);
  }, [searchText]);

  useEffect(() => setLimit(PAGE_SIZE), [search, kind, period, categoryId, accountId, sort]);

  const today = localDateFromDate(new Date());
  const range = useMemo(() => {
    if (period === 'all') return {};
    const bounds =
      period === 'current'
        ? getBudgetPeriod(today, settings.budgetStartDay)
        : getPreviousPeriod(today, settings.budgetStartDay);
    return { fromDate: bounds.start, toDateExclusive: bounds.endExclusive };
  }, [period, today, settings.budgetStartDay]);

  const query = useAppQuery(
    ['history', search, kind, period, categoryId, accountId, sort, limit, today],
    (data) =>
      data.transactions.list({
        search,
        kind: kind === 'all' ? undefined : kind,
        categoryId: categoryId ?? undefined,
        accountId: accountId ?? undefined,
        sort,
        limit,
        ...range,
      }),
  );
  const filters = useAppQuery(['filter-options'], async (data) => ({
    categories: await data.categories.list(),
    accounts: await data.accounts.list(),
  }));

  const items = query.data ?? [];
  const sections = useMemo(
    () => groupItems(items, sort, today, settings.digits),
    [items, sort, today, settings.digits],
  );
  const activeFilterCount = [
    kind !== 'all',
    period !== 'current',
    categoryId,
    accountId,
    sort !== 'newest',
  ].filter(Boolean).length;

  const header = (
    <View style={styles.headerBlock}>
      <View
        style={[styles.searchBox, { backgroundColor: colors.surface, borderColor: colors.border }]}
      >
        <Icon name="search" size={20} color={colors.textMuted} />
        <TextInput
          accessibilityLabel="بحث في المعاملات"
          value={searchText}
          onChangeText={setSearchText}
          placeholder="ابحث في الملاحظات والتصنيفات"
          placeholderTextColor={colors.textMuted}
          style={[styles.searchInput, { color: colors.text }]}
          returnKeyType="search"
        />
        {searchText ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="مسح البحث"
            hitSlop={10}
            onPress={() => setSearchText('')}
          >
            <Icon name="close-circle" size={20} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
      <View style={styles.chipRow}>
        {KIND_OPTIONS.map((option) => (
          <Chip
            key={option.value}
            label={option.label}
            selected={kind === option.value}
            onPress={() => setKind(option.value)}
          />
        ))}
      </View>
      <Button
        label={
          activeFilterCount > 0 ? `المزيد من الفلاتر (${activeFilterCount})` : 'المزيد من الفلاتر'
        }
        variant="secondary"
        icon="options-outline"
        onPress={() => setSheetOpen(true)}
      />
    </View>
  );

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.background }]} edges={['top']}>
      <Header title="السجل" />
      {query.isLoading ? (
        <LoadingState />
      ) : query.isError ? (
        <ErrorState message="تعذر تحميل المعاملات." onRetry={() => query.refetch()} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={header}
          contentContainerStyle={styles.listContent}
          stickySectionHeadersEnabled={false}
          keyboardShouldPersistTaps="handled"
          onEndReachedThreshold={0.4}
          onEndReached={() => {
            if (items.length >= limit) setLimit((current) => current + PAGE_SIZE);
          }}
          refreshing={query.isRefetching}
          onRefresh={() => query.refetch()}
          renderSectionHeader={({ section }) =>
            section.title ? (
              <AppText variant="label" tone="muted" style={styles.sectionHeader}>
                {section.title}
              </AppText>
            ) : null
          }
          renderItem={({ item }) => (
            <View style={styles.rowGap}>
              <TransactionRow
                item={item}
                onPress={() =>
                  router.push({ pathname: '/transaction/[id]', params: { id: item.id } })
                }
              />
            </View>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="search-outline"
              title={search || activeFilterCount > 0 ? 'لا توجد نتائج' : 'لا توجد معاملات'}
              body={
                search || activeFilterCount > 0
                  ? 'جرّب تغيير البحث أو الفلاتر.'
                  : 'ستظهر معاملاتك هنا بمجرد إضافتها.'
              }
              actionLabel={search || activeFilterCount > 0 ? undefined : 'أضف معاملة'}
              onAction={() => router.push('/add')}
            />
          }
        />
      )}
      <FloatingButton label="إضافة معاملة" onPress={() => router.push('/add')} />

      <BottomSheet visible={sheetOpen} title="الفلاتر والترتيب" onClose={() => setSheetOpen(false)}>
        <AppText weight="semibold">الفترة</AppText>
        <View style={styles.chipRow}>
          {PERIOD_OPTIONS.map((option) => (
            <Chip
              key={option.value}
              label={option.label}
              selected={period === option.value}
              onPress={() => setPeriod(option.value)}
            />
          ))}
        </View>
        <AppText weight="semibold">الترتيب</AppText>
        <View style={styles.chipRow}>
          {SORT_OPTIONS.map((option) => (
            <Chip
              key={option.value}
              label={option.label}
              selected={sort === option.value}
              onPress={() => setSort(option.value)}
            />
          ))}
        </View>
        <AppText weight="semibold">التصنيف</AppText>
        <CategoryChips
          categories={filters.data?.categories ?? []}
          selectedId={categoryId}
          onSelect={(id) => setCategoryId((current) => (current === id ? null : id))}
        />
        <AppText weight="semibold">الحساب</AppText>
        <AccountChips
          accounts={filters.data?.accounts ?? []}
          selectedId={accountId}
          onSelect={(id) => setAccountId((current) => (current === id ? null : id))}
        />
        <Button
          label="مسح الفلاتر"
          variant="secondary"
          onPress={() => {
            setKind('all');
            setPeriod('current');
            setCategoryId(null);
            setAccountId(null);
            setSort('newest');
          }}
        />
        <Button label="تم" onPress={() => setSheetOpen(false)} />
      </BottomSheet>
    </SafeAreaView>
  );
}

function groupItems(
  items: TransactionListItem[],
  sort: TransactionSort,
  today: string,
  digits: 'latn' | 'arab',
): { title: string; data: TransactionListItem[] }[] {
  if (sort === 'highest' || sort === 'lowest')
    return items.length ? [{ title: '', data: items }] : [];
  const groups = new Map<string, TransactionListItem[]>();
  for (const item of items) {
    const existing = groups.get(item.occurredOn);
    if (existing) existing.push(item);
    else groups.set(item.occurredOn, [item]);
  }
  return [...groups.entries()].map(([date, data]) => ({
    title: formatDayHeading(date, today, digits),
    data,
  }));
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  headerBlock: { gap: spacing.md, paddingBottom: spacing.md },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    minHeight: 50,
  },
  searchInput: { flex: 1, fontFamily: fonts.regular, fontSize: fontSizes.body, textAlign: 'auto' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  listContent: { padding: spacing.lg, paddingBottom: 140 },
  sectionHeader: { marginTop: spacing.md, marginBottom: spacing.sm },
  rowGap: { marginBottom: spacing.sm },
});
