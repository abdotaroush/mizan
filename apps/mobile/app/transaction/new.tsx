import { useEffect, useState } from "react";
import { Alert, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Check, X } from "lucide-react-native";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { localISODate, parseAmountToMinor, getCurrency, isValidISODate } from "@mizan/shared";
import { useTheme } from "@/core/theme/ThemeProvider";
import { layout, radius, spacing, typography } from "@/core/theme/tokens";
import { t } from "@/core/i18n/strings";
import { AppText } from "@/components/ui/AppText";
import { Button } from "@/components/ui/Button";
import { DateField } from "@/components/ui/DateField";
import { TextField } from "@/components/ui/TextField";
import { CategoryIcon } from "@/components/categories/CategoryIcon";
import { useAppStore, notifyDataChanged } from "@/store/appStore";
import { getDb } from "@/db";
import { listCategories } from "@/db/repositories/categories";
import { listAccounts } from "@/db/repositories/accounts";
import { createTransaction, getTransaction, updateTransaction } from "@/db/repositories/transactions";
import { useDbQuery } from "@/core/hooks/useDbQuery";
import { useResponsive } from "@/core/hooks/useResponsive";

const formSchema = z.object({
  amount: z.string().min(1, t.transactions.invalidAmount),
  note: z.string().max(280).optional(),
  occurredOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, t.transactions.dateInvalid)
    // The regex alone accepts impossible dates such as 2026-02-31.
    .refine(isValidISODate, t.transactions.dateInvalid),
});

type FormValues = z.infer<typeof formSchema>;

export default function NewTransactionScreen() {
  const { colors } = useTheme();
  const { gridTileWidth } = useResponsive();
  // The grid lives directly inside the screen content (padding lg on each
  // side). gridTileWidth caps at the tablet content width, so tiles cannot
  // overflow the content column on wide screens.
  const tileWidth = gridTileWidth(spacing.lg * 2);
  const params = useLocalSearchParams<{ type?: string; id?: string }>();
  const editId = typeof params.id === "string" ? params.id : undefined;
  const [type, setType] = useState<"expense" | "income">(
    params.type === "income" ? "income" : "expense",
  );
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const settings = useAppStore((s) => s.settings);
  const currency = getCurrency(settings.currency);

  const { data: categories } = useDbQuery(
    async () => listCategories(getDb(), { kind: type }),
    [type],
  );
  const { data: accounts } = useDbQuery(async () => listAccounts(getDb()), []);
  const { data: existing } = useDbQuery(
    async () => (editId ? getTransaction(getDb(), editId) : null),
    [editId],
  );

  const { control, handleSubmit, setValue, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      amount: "",
      note: "",
      occurredOn: localISODate(),
    },
  });

  useEffect(() => {
    if (accounts && accounts.length > 0 && !accountId) {
      const def = accounts.find((a) => a.isDefault) ?? accounts[0];
      if (def) setAccountId(def.id);
    }
  }, [accounts, accountId]);

  useEffect(() => {
    if (!categories || categories.length === 0) return;
    // Iاgnore a stale result from the previous kind while the query reloads
    // after a type switch (otherwise the first expense category would become
    // selected for an income row and fail validation).
    if (categories[0]?.kind !== type) return;
    if (categoryId && categories.some((category) => category.id === categoryId)) return;

    // Preselect "Other" (fallback) for speed; the user can tap another.
    const fallback = categories.find(
      (c) => c.id === (type === "income" ? "cat_other_income" : "cat_other_expense"),
    );
    setCategoryId(fallback?.id ?? categories[0]?.id ?? null);
  }, [categories, categoryId, type]);

  useEffect(() => {
    if (!existing) return;
    // When editing, load the original type/category directly. Resetting the
    // category in a `[type]` effect used to erase it right after it was set,
    // so editing an income row silently fell back to "other income".
    setType(existing.type === "income" ? "income" : "expense");
    setCategoryId(existing.categoryId);
    setAccountId(existing.accountId);
    const major = existing.amountMinor / Math.pow(10, currency.exponent);
    const fixed = currency.exponent === 0 ? String(existing.amountMinor) : major.toFixed(currency.exponent);
    setValue("amount", fixed);
    setValue("note", existing.note ?? "");
    setValue("occurredOn", existing.occurredOn);
  }, [existing, setValue, currency.exponent]);

  const onChangeType = (next: "expense" | "income") => {
    if (next === type) return;
    setType(next);
    // Categories belong to a kind; the category effect below selects the
    // fallback for the new kind.
    setCategoryId(null);
  };

  const onSubmit = handleSubmit(async (values) => {
    const amountMinor = parseAmountToMinor(values.amount, currency.exponent);
    if (!amountMinor) {
      Alert.alert(t.common.error, t.transactions.invalidAmount);
      return;
    }
    if (!categoryId) {
      Alert.alert(t.common.error, t.transactions.categoryRequired);
      return;
    }
    if (!accountId) return;
    setSaving(true);
    try {
      const db = getDb();
      if (editId) {
        await updateTransaction(db, editId, {
          type,
          amountMinor,
          currency: currency.code,
          accountId,
          categoryId,
          occurredOn: values.occurredOn,
          note: values.note?.trim() || null,
        });
      } else {
        await createTransaction(db, {
          type,
          amountMinor,
          currency: currency.code,
          accountId,
          categoryId,
          occurredOn: values.occurredOn,
          note: values.note?.trim() || null,
        });
      }
      notifyDataChanged();
      router.back();
    } catch (e) {
      Alert.alert(t.common.error, e instanceof Error ? e.message : t.errors.generic);
    } finally {
      setSaving(false);
    }
  });

  const visibleCategories = (categories ?? []).filter((c) => !c.isArchived);

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.bg }]} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        // Edge-to-edge Android no longer resizes the window for the keyboard,
        // so both platforms need explicit avoidance. The view sits inside the
        // safe area, so the offset stays 0.
        behavior="padding"
        keyboardVerticalOffset={0}
      >
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.common.cancel}
            onPress={() => router.back()}
            hitSlop={10}
            style={styles.closeBtn}
          >
            <X size={22} color={colors.text} />
          </Pressable>
          <AppText variant="h3">{editId ? t.transactions.editTransaction : (type === "expense" ? t.transactions.newExpense : t.transactions.newIncome)}</AppText>
          <View style={styles.headerSpacer} />
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={[styles.segment, { backgroundColor: colors.surfaceMuted }]}>
            {(["expense", "income"] as const).map((v) => {
              const active = type === v;
              return (
                <Pressable
                  key={v}
                  onPress={() => onChangeType(v)}
                  style={[styles.segmentBtn, active && { backgroundColor: colors.surface }]}
                >
                  <AppText variant="bodyMedium" style={{ color: active ? colors.text : colors.textMuted }}>
                    {v === "expense" ? t.transactions.expense : t.transactions.income}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.amountWrap}>
            <AppText variant="label" color="textMuted">{t.transactions.amount} ({currency.symbol})</AppText>
            <Controller
              control={control}
              name="amount"
              render={({ field: { onChange, value } }) => (
                <TextInputAmount value={value} onChange={onChange} hasError={!!errors.amount} />
              )}
            />
            {errors.amount ? <AppText variant="caption" style={{ color: colors.expense }}>{errors.amount.message}</AppText> : null}
          </View>

          <View>
            <AppText variant="label" color="textSecondary" style={styles.sectionLabel}>{t.transactions.category}</AppText>
            <View style={styles.categoriesGrid}>
              {visibleCategories.map((cat) => {
                const selected = cat.id === categoryId;
                return (
                  <Pressable
                    key={cat.id}
                    onPress={() => setCategoryId(cat.id)}
                    style={[styles.catChip, { width: tileWidth, borderColor: selected ? cat.color : colors.border, backgroundColor: selected ? `${cat.color}14` : colors.surface }]}
                  >
                    <CategoryIcon icon={cat.icon} color={cat.color} size={34} />
                    <AppText variant="caption" numberOfLines={1} style={{ color: selected ? colors.text : colors.textSecondary }}>
                      {cat.nameAr}
                    </AppText>
                    {selected ? <View style={[styles.check, { backgroundColor: cat.color }]}><Check size={10} color="#fff" /></View> : null}
                  </Pressable>
                );
              })}
            </View>
          </View>

          {(accounts ?? []).length > 1 ? (
            <View>
              <AppText variant="label" color="textSecondary" style={styles.sectionLabel}>{t.transactions.account}</AppText>
              <View style={styles.categoriesGrid}>
                {(accounts ?? []).filter((a) => !a.isArchived).map((acc) => {
                  const selected = acc.id === accountId;
                  return (
                    <Pressable key={acc.id} onPress={() => setAccountId(acc.id)} style={[styles.catChip, { width: tileWidth, borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primarySoft : colors.surface }]}>
                      <AppText variant="caption" numberOfLines={1}>{acc.name}</AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          <Controller
            control={control}
            name="occurredOn"
            render={({ field: { onChange, value } }) => (
              <DateField
                label={t.transactions.date}
                value={value}
                onChange={onChange}
                error={errors.occurredOn?.message}
              />
            )}
          />

          <Controller
            control={control}
            name="note"
            render={({ field: { onChange, value } }) => (
              <TextField label={t.transactions.note} value={value ?? ""} onChangeText={onChange} placeholder={t.transactions.notePlaceholder} multiline />
            )}
          />

          <Button
            label={type === "expense" ? t.transactions.saveExpense : t.transactions.saveIncome}
            onPress={onSubmit}
            loading={saving}
            fullWidth
            style={{ marginTop: spacing.md }}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function TextInputAmount({ value, onChange, hasError }: { value: string; onChange: (v: string) => void; hasError: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.amountInputWrap, { borderColor: hasError ? colors.expense : colors.border, backgroundColor: colors.surface }]}>
      <TextInput
        value={value}
        onChangeText={(v) => onChange(v.replace(/[^0-9.,٠-٩]/g, ""))}
        keyboardType="decimal-pad"
        inputMode="decimal"
        placeholder="0"
        placeholderTextColor={colors.textMuted}
        style={[styles.amountInput, { color: colors.text }]}
        textAlign="center"
      />
    </View>
  );
}



const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  header: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  closeBtn: { width: layout.minTouch, height: layout.minTouch, alignItems: "center", justifyContent: "center" },
  headerSpacer: { width: layout.minTouch },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.huge,
    width: "100%",
    maxWidth: layout.maxContentWidth,
    alignSelf: "center",
  },
  segment: { flexDirection: "row-reverse", borderRadius: radius.md, padding: 4 },
  segmentBtn: { flex: 1, minHeight: layout.minTouch, paddingVertical: spacing.md, alignItems: "center", justifyContent: "center", borderRadius: radius.sm },
  amountWrap: { alignItems: "center", gap: spacing.sm, paddingVertical: spacing.md },
  amountInputWrap: { width: "100%", minHeight: 84, borderWidth: 1, borderRadius: radius.lg, alignItems: "center", justifyContent: "center" },
  amountInput: { width: "100%", minHeight: 82, textAlign: "center", fontSize: 34, lineHeight: 42, fontFamily: typography.amountXl.fontFamily, paddingHorizontal: spacing.lg, paddingVertical: 0 },
  sectionLabel: { marginBottom: spacing.sm, textAlign: "right" },
  categoriesGrid: { flexDirection: "row-reverse", flexWrap: "wrap", gap: spacing.sm },
  catChip: { minWidth: 72, alignItems: "center", paddingVertical: spacing.md, paddingHorizontal: spacing.xs, borderWidth: 1, borderRadius: radius.md, gap: spacing.xs },
  check: { position: "absolute", top: 6, left: 6, width: 18, height: 18, borderRadius: 9, alignItems: "center", justifyContent: "center" },
});
