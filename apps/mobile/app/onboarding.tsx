import { CURRENCIES, parseAmount } from '@mizan/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../src/components/AppText';
import { Button, Chip, TextField } from '../src/components/Controls';
import { Card, Screen } from '../src/components/Layout';
import { describeError } from '../src/logic/errorMessages';
import { toDigitStyle } from '../src/logic/labels';
import { useApp } from '../src/providers/AppProvider';
import { useTheme } from '../src/theme/ThemeProvider';
import { radius, spacing } from '../src/theme/tokens';

export default function OnboardingScreen() {
  const { data, reloadSettings } = useApp();
  const { colors } = useTheme();
  const [currency, setCurrency] = useState('LYD');
  const [accountName, setAccountName] = useState('نقدي');
  const [openingText, setOpeningText] = useState('');
  const [budgetText, setBudgetText] = useState('');
  const [startDay, setStartDay] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function finish() {
    setError(null);
    try {
      const openingBalanceMinor = openingText.trim()
        ? parseAmount(openingText, currency, { allowZero: true })
        : 0;
      const monthlyBudgetMinor = budgetText.trim() ? parseAmount(budgetText, currency) : null;
      setSaving(true);
      await data.onboarding.complete({
        currency,
        accountName,
        openingBalanceMinor,
        monthlyBudgetMinor,
        budgetStartDay: startDay,
      });
      await reloadSettings();
    } catch (caught) {
      setError(describeError(caught));
      setSaving(false);
    }
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.hero}>
        <AppText variant="display">ميزان</AppText>
        <AppText tone="muted" style={styles.centerText}>
          اعرف أين تذهب أموالك، وكم تبقّى لك، وماذا تغيّر لتتحكم بإنفاقك.
        </AppText>
      </View>

      <Card>
        <AppText variant="heading">العملة</AppText>
        <View style={styles.wrap}>
          {Object.values(CURRENCIES).map((item) => (
            <Chip
              key={item.code}
              label={`${item.nameAr} (${item.code})`}
              selected={item.code === currency}
              onPress={() => setCurrency(item.code)}
            />
          ))}
        </View>
      </Card>

      <Card>
        <AppText variant="heading">حسابك الأول</AppText>
        <TextField
          label="اسم الحساب"
          value={accountName}
          onChangeText={setAccountName}
          maxLength={40}
        />
        <TextField
          label="الرصيد الحالي (اختياري)"
          value={openingText}
          onChangeText={setOpeningText}
          keyboardType="decimal-pad"
          placeholder="0"
        />
      </Card>

      <Card>
        <AppText variant="heading">الميزانية الشهرية</AppText>
        <TextField
          label="الميزانية (اختياري)"
          value={budgetText}
          onChangeText={setBudgetText}
          keyboardType="decimal-pad"
          placeholder="مثال: 1500"
        />
        <AppText variant="label" tone="muted">
          يوم بداية الشهر المالي (مثلاً يوم استلام الراتب)
        </AppText>
        <View style={styles.stepper}>
          <StepButton label="−" onPress={() => setStartDay((day) => Math.max(1, day - 1))} />
          <AppText variant="heading" style={[styles.stepValue, { color: colors.text }]}>
            {toDigitStyle(String(startDay), 'latn')}
          </AppText>
          <StepButton label="+" onPress={() => setStartDay((day) => Math.min(31, day + 1))} />
        </View>
      </Card>

      {error ? (
        <AppText tone="danger" accessibilityLiveRegion="assertive">
          {error}
        </AppText>
      ) : null}
      <Button label="ابدأ" onPress={finish} loading={saving} />
    </Screen>
  );
}

function StepButton({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label === '+' ? 'زيادة' : 'إنقاص'}
      onPress={onPress}
      style={[styles.stepButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
    >
      <AppText variant="heading">{label}</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl },
  centerText: { textAlign: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xl,
  },
  stepValue: { minWidth: 40, textAlign: 'center' },
  stepButton: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
