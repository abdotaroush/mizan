import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../src/components/AppText';
import { Button, Chip, SegmentedControl, TextField } from '../src/components/Controls';
import { EmptyState, ErrorState, LoadingState } from '../src/components/Feedback';
import { Card, Screen } from '../src/components/Layout';
import { BottomSheet } from '../src/components/Sheet';
import type { Category, CategoryKind } from '../src/data/types';
import { useAppQuery, useRefreshAll } from '../src/hooks/useAppQuery';
import { describeError } from '../src/logic/errorMessages';
import { useApp } from '../src/providers/AppProvider';
import { useTheme } from '../src/theme/ThemeProvider';
import { radius, spacing } from '../src/theme/tokens';

const ICONS = [
  '🍽️',
  '☕',
  '🛒',
  '🚗',
  '⛽',
  '🛍️',
  '💡',
  '📱',
  '💊',
  '📚',
  '🎬',
  '🏠',
  '🧴',
  '🎁',
  '✈️',
  '🐾',
  '💼',
  '💻',
  '🏪',
  '✨',
  '👶',
  '🔧',
  '🎓',
  '📦',
];
const COLORS = [
  '#E76F51',
  '#2A9D8F',
  '#9B5DE5',
  '#E9C46A',
  '#EF476F',
  '#3A86FF',
  '#F4A261',
  '#6D597A',
  '#43AA8B',
  '#8D99AE',
];

interface Draft {
  id: string | null;
  name: string;
  icon: string;
  color: string;
  isDefault: boolean;
}

export default function CategoriesScreen() {
  const { data } = useApp();
  const { colors } = useTheme();
  const refreshAll = useRefreshAll();
  const [kind, setKind] = useState<CategoryKind>('expense');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const query = useAppQuery(['categories', kind], (layer) => layer.categories.list(kind));

  function openNew() {
    setDraft({
      id: null,
      name: '',
      icon: ICONS[0] as string,
      color: COLORS[0] as string,
      isDefault: false,
    });
    setError(null);
  }

  function openEdit(category: Category) {
    setDraft({
      id: category.id,
      name: category.name,
      icon: category.icon,
      color: category.color,
      isDefault: category.isDefault,
    });
    setError(null);
  }

  async function save() {
    if (!draft) return;
    setSaving(true);
    setError(null);
    try {
      const input = { name: draft.name, icon: draft.icon, color: draft.color };
      if (draft.id) await data.categories.update(draft.id, input);
      else await data.categories.create(kind, input);
      await refreshAll();
      setDraft(null);
    } catch (caught) {
      setError(describeError(caught));
    }
    setSaving(false);
  }

  function confirmRemove() {
    if (!draft?.id) return;
    const id = draft.id;
    Alert.alert(
      'حذف التصنيف',
      'ستبقى المعاملات القديمة كما هي، ولن يظهر التصنيف في القوائم الجديدة.',
      [
        { text: 'إلغاء', style: 'cancel' },
        {
          text: 'حذف',
          style: 'destructive',
          onPress: async () => {
            try {
              await data.categories.remove(id);
              await refreshAll();
              setDraft(null);
            } catch (caught) {
              setError(describeError(caught));
            }
          },
        },
      ],
    );
  }

  return (
    <Screen
      title="التصنيفات"
      showBack
      right={<Button label="جديد" variant="ghost" icon="add" onPress={openNew} />}
    >
      <SegmentedControl
        options={[
          { value: 'expense', label: 'مصروفات' },
          { value: 'income', label: 'دخل' },
        ]}
        value={kind}
        onChange={setKind}
      />
      {query.isLoading ? (
        <LoadingState />
      ) : query.isError ? (
        <ErrorState message="تعذر تحميل التصنيفات." onRetry={() => query.refetch()} />
      ) : (query.data ?? []).length === 0 ? (
        <EmptyState
          icon="pricetags-outline"
          title="لا توجد تصنيفات"
          actionLabel="أضف تصنيفًا"
          onAction={openNew}
        />
      ) : (
        <Card>
          {(query.data ?? []).map((category) => (
            <Pressable
              key={category.id}
              accessibilityRole="button"
              accessibilityLabel={`تعديل ${category.name}`}
              onPress={() => openEdit(category)}
              style={styles.row}
            >
              <View style={[styles.icon, { backgroundColor: `${category.color}26` }]}>
                <AppText variant="heading">{category.icon}</AppText>
              </View>
              <AppText style={styles.flex}>{category.name}</AppText>
              {category.isDefault ? (
                <AppText variant="caption" tone="muted">
                  افتراضي
                </AppText>
              ) : null}
            </Pressable>
          ))}
        </Card>
      )}

      <BottomSheet
        visible={draft !== null}
        title={draft?.id ? 'تعديل تصنيف' : 'تصنيف جديد'}
        onClose={() => setDraft(null)}
      >
        {draft ? (
          <>
            <TextField
              label="الاسم"
              value={draft.name}
              onChangeText={(name) => setDraft({ ...draft, name })}
              maxLength={40}
              error={error}
            />
            <AppText variant="label" tone="muted">
              الرمز
            </AppText>
            <View style={styles.wrap}>
              {ICONS.map((icon) => (
                <Chip
                  key={icon}
                  label=""
                  leading={icon}
                  selected={draft.icon === icon}
                  onPress={() => setDraft({ ...draft, icon })}
                />
              ))}
            </View>
            <AppText variant="label" tone="muted">
              اللون
            </AppText>
            <View style={styles.wrap}>
              {COLORS.map((color) => (
                <Pressable
                  key={color}
                  accessibilityRole="button"
                  accessibilityLabel={`لون ${color}`}
                  accessibilityState={{ selected: draft.color === color }}
                  onPress={() => setDraft({ ...draft, color })}
                  style={[
                    styles.swatch,
                    {
                      backgroundColor: color,
                      borderColor: draft.color === color ? colors.text : 'transparent',
                    },
                  ]}
                />
              ))}
            </View>
            <Button label="حفظ" onPress={save} loading={saving} />
            {draft.id && !draft.isDefault ? (
              <Button label="حذف التصنيف" variant="danger" onPress={confirmRemove} />
            ) : null}
          </>
        ) : null}
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52 },
  icon: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  swatch: { width: 36, height: 36, borderRadius: radius.pill, borderWidth: 3 },
});
