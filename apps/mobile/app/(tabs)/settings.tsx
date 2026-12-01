import { CURRENCIES, getCurrency, localDateFromDate } from '@mizan/shared';
import { useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../src/components/AppText';
import { Button, SegmentedControl } from '../../src/components/Controls';
import { Icon } from '../../src/components/Icon';
import type { IconName } from '../../src/components/Icon';
import { Card, Screen, SectionTitle } from '../../src/components/Layout';
import { BottomSheet } from '../../src/components/Sheet';
import { buildTransactionsCsv } from '../../src/data/services/csv';
import type { DataLayer } from '../../src/data';
import type { DigitStyle, ThemePreference, TransactionListItem } from '../../src/data/types';
import { useRefreshAll } from '../../src/hooks/useAppQuery';
import { confirmDialog, notify } from '../../src/logic/dialogs';
import { describeError } from '../../src/logic/errorMessages';
import { toDigitStyle } from '../../src/logic/labels';
import { isRtl } from '../../src/platform';
import { pickTextFile, shareTextFile } from '../../src/platformFiles';
import { useApp } from '../../src/providers/AppProvider';
import { useTheme } from '../../src/theme/ThemeProvider';
import { radius, spacing } from '../../src/theme/tokens';

const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'النظام' },
  { value: 'light', label: 'فاتح' },
  { value: 'dark', label: 'داكن' },
];
const DIGIT_OPTIONS: { value: DigitStyle; label: string }[] = [
  { value: 'latn', label: '123' },
  { value: 'arab', label: '١٢٣' },
];
const EXPORT_PAGE_SIZE = 1000;

export default function SettingsScreen() {
  const router = useRouter();
  const { data, settings, updateSettings, reloadSettings } = useApp();
  const queryClient = useQueryClient();
  const refreshAll = useRefreshAll();
  const { colors } = useTheme();
  const [busy, setBusy] = useState<string | null>(null);
  const [currencySheetOpen, setCurrencySheetOpen] = useState(false);
  const currentCurrency = getCurrency(settings.mainCurrency);

  async function run(label: string, work: () => Promise<void>) {
    setBusy(label);
    try {
      await work();
    } catch (caught) {
      notify('تعذر إتمام العملية', describeError(caught));
    }
    setBusy(null);
  }

  const exportCsv = () =>
    run('csv', async () => {
      const items = await loadAllTransactions(data);
      if (items.length === 0) {
        Alert.alert('لا توجد بيانات', 'لا توجد معاملات لتصديرها.');
        return;
      }
      await shareTextFile(
        `mizan-transactions-${localDateFromDate(new Date())}.csv`,
        buildTransactionsCsv(items),
        'text/csv',
      );
    });

  const exportBackup = () =>
    run('backup', async () => {
      const backup = await data.backup.exportBackup();
      await shareTextFile(
        `mizan-backup-${localDateFromDate(new Date())}.json`,
        JSON.stringify(backup),
        'application/json',
      );
    });

  async function startCurrencyChange(code: string) {
    if (code === settings.mainCurrency) {
      setCurrencySheetOpen(false);
      return;
    }
    const target = getCurrency(code);
    const losesPrecision = target.exponent < currentCurrency.exponent;
    setCurrencySheetOpen(false);
    const accepted = await confirmDialog({
      title: `تغيير العملة إلى ${target.nameAr}`,
      message: losesPrecision
        ? 'لن تُحوَّل المبالغ بأسعار صرف؛ ستبقى أرقامك كما هي وتُقرأ بالعملة الجديدة. ولأن العملة الجديدة لها خانات عشرية أقل، ستُقرَّب بعض المبالغ إلى أقرب قيمة.'
        : 'لن تُحوَّل المبالغ بأسعار صرف؛ ستبقى أرقامك كما هي وتُقرأ بالعملة الجديدة. يمكنك تغييرها مرة أخرى في أي وقت.',
      confirmLabel: 'تغيير العملة',
    });
    if (!accepted) return;

    await run('currency', async () => {
      const summary = await data.currency.change(code);
      await reloadSettings();
      await refreshAll();
      notify(
        'تم تغيير العملة',
        [
          `تم تحديث ${summary.transactions} معاملة و${summary.accounts} حساب إلى ${target.nameAr}.`,
          summary.rounded > 0
            ? `تم تقريب ${summary.rounded} مبلغ بسبب اختلاف الخانات العشرية.`
            : null,
        ]
          .filter(Boolean)
          .join('\n'),
      );
    });
  }

  function restore() {
    Alert.alert(
      'استعادة نسخة احتياطية',
      'سيتم استبدال كل بياناتك الحالية بمحتوى الملف. هل تريد المتابعة؟',
      [
        { text: 'إلغاء', style: 'cancel' },
        {
          text: 'اختيار ملف',
          style: 'destructive',
          onPress: () =>
            run('restore', async () => {
              const text = await pickTextFile();
              if (text === null) return;
              const summary = await data.backup.restoreBackup(text);
              await reloadSettings();
              await refreshAll();
              Alert.alert(
                'تمت الاستعادة',
                `${summary.transactions} معاملة و${summary.accounts} حساب.`,
              );
            }),
        },
      ],
    );
  }

  function resetAll() {
    Alert.alert(
      'حذف كل البيانات',
      'سيتم حذف كل المعاملات والحسابات والتصنيفات نهائيًا من هذا الجهاز.',
      [
        { text: 'إلغاء', style: 'cancel' },
        {
          text: 'متابعة',
          style: 'destructive',
          onPress: () =>
            Alert.alert('تأكيد أخير', 'لا يمكن التراجع عن هذا الإجراء. هل أنت متأكد؟', [
              { text: 'إلغاء', style: 'cancel' },
              {
                text: 'احذف كل شيء',
                style: 'destructive',
                onPress: () =>
                  run('reset', async () => {
                    await data.backup.resetAllData();
                    queryClient.clear();
                    await reloadSettings();
                  }),
              },
            ]),
        },
      ],
    );
  }

  return (
    <Screen title="الإعدادات">
      <Card>
        <SectionTitle title="المظهر" />
        <SegmentedControl
          options={THEME_OPTIONS}
          value={settings.theme}
          onChange={(theme) => updateSettings({ theme })}
        />
        <AppText variant="label" tone="muted">
          شكل الأرقام
        </AppText>
        <SegmentedControl
          options={DIGIT_OPTIONS}
          value={settings.digits}
          onChange={(digits) => updateSettings({ digits })}
        />
      </Card>

      <Card>
        <SectionTitle title="المالية" />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="تغيير العملة"
          accessibilityState={{ disabled: busy !== null }}
          disabled={busy !== null}
          onPress={() => setCurrencySheetOpen(true)}
          style={styles.between}
        >
          <AppText>العملة</AppText>
          <View style={styles.currencyValue}>
            {busy === 'currency' ? (
              <ActivityIndicator color={colors.primary} />
            ) : (
              <>
                <AppText weight="semibold">
                  {`${currentCurrency.nameAr} (${settings.mainCurrency})`}
                </AppText>
                <Icon name="chevron-down" color={colors.textMuted} size={18} />
              </>
            )}
          </View>
        </Pressable>
        <AppText variant="caption" tone="muted">
          يمكنك تغيير العملة في أي وقت دون تحويل أسعار صرف: تبقى أرقامك كما هي وتُقرأ بالعملة
          الجديدة.
        </AppText>
        <View style={styles.between}>
          <AppText>يوم بداية الشهر المالي</AppText>
          <View style={styles.stepper}>
            <StepButton
              label="−"
              onPress={() =>
                updateSettings({ budgetStartDay: Math.max(1, settings.budgetStartDay - 1) })
              }
            />
            <AppText weight="bold" style={styles.stepValue}>
              {toDigitStyle(String(settings.budgetStartDay), settings.digits)}
            </AppText>
            <StepButton
              label="+"
              onPress={() =>
                updateSettings({ budgetStartDay: Math.min(31, settings.budgetStartDay + 1) })
              }
            />
          </View>
        </View>
        <LinkRow icon="wallet-outline" label="الحسابات" onPress={() => router.push('/accounts')} />
        <LinkRow
          icon="pricetags-outline"
          label="التصنيفات"
          onPress={() => router.push('/categories')}
        />
      </Card>

      <Card>
        <SectionTitle title="بياناتك" />
        <Button
          label="تصدير المعاملات (CSV)"
          icon="download-outline"
          variant="secondary"
          onPress={exportCsv}
          loading={busy === 'csv'}
        />
        <Button
          label="نسخة احتياطية (JSON)"
          icon="cloud-upload-outline"
          variant="secondary"
          onPress={exportBackup}
          loading={busy === 'backup'}
        />
        <Button
          label="استعادة نسخة احتياطية"
          icon="cloud-download-outline"
          variant="secondary"
          onPress={restore}
          loading={busy === 'restore'}
        />
        <AppText variant="caption" tone="muted">
          بياناتك محفوظة على هذا الجهاز فقط. احتفظ بنسخة احتياطية في مكان آمن، فالنسخة غير مشفّرة.
        </AppText>
      </Card>

      <Card>
        <SectionTitle title="منطقة الخطر" />
        <Button
          label="حذف كل البيانات"
          icon="trash-outline"
          variant="danger"
          onPress={resetAll}
          loading={busy === 'reset'}
        />
      </Card>

      <BottomSheet
        visible={currencySheetOpen}
        title="اختر العملة"
        onClose={() => setCurrencySheetOpen(false)}
      >
        {Object.values(CURRENCIES).map((currency) => {
          const selected = currency.code === settings.mainCurrency;
          return (
            <Pressable
              key={currency.code}
              accessibilityRole="button"
              accessibilityLabel={currency.nameAr}
              accessibilityState={{ selected }}
              onPress={() => startCurrencyChange(currency.code)}
              style={[
                styles.currencyRow,
                {
                  borderColor: selected ? colors.primary : colors.border,
                  backgroundColor: selected ? colors.surfaceMuted : colors.surface,
                },
              ]}
            >
              <View style={styles.currencyText}>
                <AppText weight="semibold">{currency.nameAr}</AppText>
                <AppText variant="caption" tone="muted">
                  {currency.exponent === 0
                    ? `${currency.code} · بدون خانات عشرية`
                    : `${currency.code} · ${currency.exponent} خانات عشرية`}
                </AppText>
              </View>
              {selected ? <Icon name="checkmark-circle" color={colors.primary} /> : null}
            </Pressable>
          );
        })}
        <AppText variant="caption" tone="muted">
          لا يوجد تحويل بأسعار صرف. إن كانت العملة الجديدة أقل خانات عشرية، فستُقرَّب المبالغ إلى أقرب
          قيمة.
        </AppText>
      </BottomSheet>

      <AppText variant="caption" tone="muted" style={styles.center}>
        {`ميزان · الإصدار ${Constants.expoConfig?.version ?? ''}`}
      </AppText>
    </Screen>
  );
}

function LinkRow({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.link}
    >
      <Icon name={icon} color={colors.primary} />
      <AppText style={styles.linkLabel}>{label}</AppText>
      <Icon
        name={isRtl() ? 'chevron-back' : 'chevron-forward'}
        color={colors.textMuted}
        size={20}
      />
    </Pressable>
  );
}

function StepButton({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label === '+' ? 'زيادة' : 'إنقاص'}
      onPress={onPress}
      style={[styles.stepButton, { backgroundColor: colors.surfaceMuted }]}
    >
      <AppText variant="heading">{label}</AppText>
    </Pressable>
  );
}

async function loadAllTransactions(data: DataLayer): Promise<TransactionListItem[]> {
  const all: TransactionListItem[] = [];
  for (let offset = 0; ; offset += EXPORT_PAGE_SIZE) {
    const page = await data.transactions.list({ sort: 'oldest', limit: EXPORT_PAGE_SIZE, offset });
    all.push(...page);
    if (page.length < EXPORT_PAGE_SIZE) return all;
  }
}

const styles = StyleSheet.create({
  between: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  stepValue: { minWidth: 28, textAlign: 'center' },
  stepButton: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  link: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 },
  linkLabel: { flex: 1 },
  currencyValue: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  currencyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    padding: spacing.md,
    minHeight: 56,
  },
  currencyText: { flex: 1, gap: 2 },
  center: { textAlign: 'center' },
});
