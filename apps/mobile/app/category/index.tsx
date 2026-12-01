import { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ArrowRight } from "lucide-react-native";
import { router } from "expo-router";
import { useTheme } from "@/core/theme/ThemeProvider";
import { layout, radius, spacing } from "@/core/theme/tokens";
import { t } from "@/core/i18n/strings";
import { AppText } from "@/components/ui/AppText";
import { Card } from "@/components/ui/Card";
import { TextField } from "@/components/ui/TextField";
import { Button } from "@/components/ui/Button";
import { Loading } from "@/components/ui/Loading";
import { CategoryIcon } from "@/components/categories/CategoryIcon";
import { useDbQuery } from "@/core/hooks/useDbQuery";
import { getDb } from "@/db";
import { createCategory, listCategories, setCategoryArchived } from "@/db/repositories/categories";
import { notifyDataChanged } from "@/store/appStore";
import { CATEGORY_COLORS, CATEGORY_ICONS } from "@mizan/shared";

export default function CategoriesScreen() {
  const { colors } = useTheme();
  const [kind, setKind] = useState<"expense" | "income">("expense");
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);

  const { data, loading, refetch } = useDbQuery(async () => {
    return listCategories(getDb(), { kind, includeArchived: false, withUsage: true });
  }, [kind]);

  const onAdd = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setSaving(true);
    try {
      await createCategory(getDb(), {
        kind,
        nameAr: trimmed,
        icon: "ellipsis",
        color: CATEGORY_COLORS[Math.floor(Math.random() * CATEGORY_COLORS.length)] ?? "#7C7C7C",
      });
      setName("");
      notifyDataChanged();
      refetch();
    } catch (e) {
      Alert.alert(t.common.error, e instanceof Error ? e.message : t.errors.generic);
    } finally {
      setSaving(false);
    }
  };

  const onArchive = (id: string, categoryName: string) => {
    Alert.alert(t.categories.archiveTitle, `${categoryName}\n${t.categories.archiveBody}`, [
      { text: t.common.cancel, style: "cancel" },
      {
        text: t.categories.archive,
        style: "destructive",
        onPress: async () => {
          try {
            await setCategoryArchived(getDb(), id, true);
            notifyDataChanged();
            refetch();
          } catch (e) {
            Alert.alert(t.common.error, e instanceof Error ? e.message : t.errors.generic);
          }
        },
      },
    ]);
  };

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
        <AppText variant="h3">{t.categories.title}</AppText>
        <View style={styles.headerSpacer} />
      </View>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.segment, { backgroundColor: colors.surfaceMuted }]}>
          {(["expense", "income"] as const).map((v) => {
            const active = kind === v;
            return (
              <Pressable
                key={v}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setKind(v)}
                style={[styles.segmentBtn, active && { backgroundColor: colors.surface }]}
              >
                <AppText variant="bodyMedium" style={{ color: active ? colors.text : colors.textMuted }}>
                  {v === "expense" ? t.categories.expenses : t.categories.incomes}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        <Card style={{ gap: spacing.md }}>
          <AppText variant="h3">{t.categories.add}</AppText>
          <TextField label={t.categories.name} value={name} onChangeText={setName} placeholder={t.categories.namePlaceholder} />
          <Button label={t.common.add} onPress={onAdd} loading={saving} fullWidth />
        </Card>

        {loading && !data ? <Loading /> : (
          <Card padded={false}>
            {(data ?? []).map((cat, idx, arr) => (
              <Pressable
                key={cat.id}
                onLongPress={() => !cat.isSystem && onArchive(cat.id, cat.nameAr)}
                style={[styles.row, idx < arr.length - 1 && { borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth }]}
              >
                <CategoryIcon icon={cat.icon} color={cat.color} size={40} />
                <View style={styles.rowBody}>
                  <AppText variant="bodyMedium" numberOfLines={1}>{cat.nameAr}</AppText>
                  <AppText variant="caption" color="textMuted">
                    {cat.isSystem ? t.categories.systemBadge : `${cat.usageCount} ${t.categories.usage}`}
                  </AppText>
                </View>
                {!cat.isSystem ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${t.categories.archive} ${cat.nameAr}`}
                    onPress={() => onArchive(cat.id, cat.nameAr)}
                    hitSlop={8}
                    style={styles.archiveBtn}
                  >
                    <AppText variant="caption" style={{ color: colors.expense }}>{t.categories.archive}</AppText>
                  </Pressable>
                ) : null}
              </Pressable>
            ))}
          </Card>
        )}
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
  segmentBtn: {
    flex: 1,
    minHeight: layout.minTouch,
    paddingVertical: spacing.md,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
  },
  row: { minHeight: 64, flexDirection: "row-reverse", alignItems: "center", padding: spacing.lg, gap: spacing.md },
  rowBody: { flex: 1, minWidth: 0, alignItems: "flex-end", gap: 2 },
  archiveBtn: { minHeight: layout.minTouch, justifyContent: "center", paddingHorizontal: spacing.xs },
});
