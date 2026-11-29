import { Pressable, StyleSheet, View } from 'react-native';
import type { KeypadKey } from '../logic/amountEntry';
import { toDigitStyle } from '../logic/labels';
import { radius, spacing } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { AppText } from './AppText';
import { Icon } from './Icon';

const ROWS: KeypadKey[][] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['.', '0', 'back'],
];

export function Keypad({
  onKey,
  digitStyle,
  allowDecimal,
}: {
  onKey: (key: KeypadKey) => void;
  digitStyle: 'latn' | 'arab';
  allowDecimal: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.pad}>
      {ROWS.map((row) => (
        <View key={row.join('')} style={styles.row}>
          {row.map((key) => {
            const disabled = key === '.' && !allowDecimal;
            return (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityLabel={describeKey(key)}
                disabled={disabled}
                onPress={() => onKey(key)}
                onLongPress={key === 'back' ? () => onKey('clear') : undefined}
                style={({ pressed }) => [
                  styles.key,
                  {
                    backgroundColor: pressed ? colors.primarySoft : colors.surface,
                    borderColor: colors.border,
                    opacity: disabled ? 0.3 : 1,
                  },
                ]}
              >
                {key === 'back' ? (
                  <Icon name="backspace-outline" color={colors.text} />
                ) : (
                  <AppText variant="heading" weight="semibold">
                    {key === '.'
                      ? digitStyle === 'arab'
                        ? '٫'
                        : '.'
                      : toDigitStyle(key, digitStyle)}
                  </AppText>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function describeKey(key: KeypadKey): string {
  if (key === 'back') return 'حذف';
  if (key === '.') return 'فاصلة عشرية';
  return key;
}

const styles = StyleSheet.create({
  pad: { gap: spacing.sm, direction: 'ltr' },
  row: { flexDirection: 'row', gap: spacing.sm },
  key: {
    flex: 1,
    minHeight: 54,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
