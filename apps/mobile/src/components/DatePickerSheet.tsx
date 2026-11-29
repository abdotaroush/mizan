import { addDays } from '@mizan/shared';
import type { LocalDate } from '@mizan/shared';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { buildMonthGrid, cursorOf, shiftMonthCursor } from '../logic/calendar';
import type { MonthCursor } from '../logic/calendar';
import { MONTH_NAMES, WEEKDAY_INITIALS, WEEK_STARTS_ON, toDigitStyle } from '../logic/labels';
import { isRtl } from '../platform';
import { radius, spacing } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { AppText } from './AppText';
import { Button } from './Controls';
import { Icon } from './Icon';
import { BottomSheet } from './Sheet';

export function DatePickerSheet({
  visible,
  value,
  today,
  digitStyle,
  onSelect,
  onClose,
}: {
  visible: boolean;
  value: LocalDate;
  today: LocalDate;
  digitStyle: 'latn' | 'arab';
  onSelect: (date: LocalDate) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const [cursor, setCursor] = useState<MonthCursor>(cursorOf(value));

  useEffect(() => {
    if (visible) setCursor(cursorOf(value));
  }, [visible, value]);

  const weeks = buildMonthGrid(cursor, WEEK_STARTS_ON);
  const weekdayOrder = Array.from(
    { length: 7 },
    (_, offset) => WEEKDAY_INITIALS[(WEEK_STARTS_ON + offset) % 7],
  );

  return (
    <BottomSheet visible={visible} title="اختر التاريخ" onClose={onClose}>
      <View style={styles.quickRow}>
        <Button
          label="اليوم"
          variant="secondary"
          style={styles.flex}
          onPress={() => onSelect(today)}
        />
        <Button
          label="أمس"
          variant="secondary"
          style={styles.flex}
          onPress={() => onSelect(addDays(today, -1))}
        />
      </View>

      <View style={styles.monthRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="الشهر السابق"
          hitSlop={10}
          onPress={() => setCursor(shiftMonthCursor(cursor, -1))}
        >
          <Icon name={isRtl() ? 'chevron-forward' : 'chevron-back'} color={colors.text} />
        </Pressable>
        <AppText weight="semibold">
          {toDigitStyle(`${MONTH_NAMES[cursor.month - 1]} ${cursor.year}`, digitStyle)}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="الشهر التالي"
          hitSlop={10}
          onPress={() => setCursor(shiftMonthCursor(cursor, 1))}
        >
          <Icon name={isRtl() ? 'chevron-back' : 'chevron-forward'} color={colors.text} />
        </Pressable>
      </View>

      <View style={styles.week}>
        {weekdayOrder.map((initial, index) => (
          <View key={index} style={styles.cell}>
            <AppText variant="caption" tone="muted">
              {initial}
            </AppText>
          </View>
        ))}
      </View>
      {weeks.map((week, weekIndex) => (
        <View key={weekIndex} style={styles.week}>
          {week.map((date, dayIndex) => {
            if (!date) return <View key={dayIndex} style={styles.cell} />;
            const selected = date === value;
            const isToday = date === today;
            return (
              <Pressable
                key={date}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={date}
                onPress={() => onSelect(date)}
                style={[
                  styles.cell,
                  styles.day,
                  selected && { backgroundColor: colors.primary },
                  !selected && isToday && { borderColor: colors.primary, borderWidth: 1 },
                ]}
              >
                <AppText
                  tone={selected ? 'onPrimary' : 'text'}
                  weight={selected ? 'bold' : 'regular'}
                >
                  {toDigitStyle(String(Number(date.slice(8))), digitStyle)}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      ))}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  quickRow: { flexDirection: 'row', gap: spacing.sm },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  week: { flexDirection: 'row' },
  cell: { flex: 1, aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  day: { borderRadius: radius.pill },
});
