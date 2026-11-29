import { Text } from 'react-native';
import type { StyleProp, TextProps, TextStyle } from 'react-native';
import { fontSizes, fonts } from '../theme/tokens';
import type { ColorPalette } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';

export type TextVariant = 'display' | 'title' | 'heading' | 'body' | 'label' | 'caption';
type TextWeight = 'regular' | 'semibold' | 'bold';
type TextTone =
  'text' | 'muted' | 'primary' | 'onPrimary' | 'income' | 'expense' | 'warning' | 'danger';

interface AppTextProps extends Omit<TextProps, 'style'> {
  variant?: TextVariant;
  weight?: TextWeight;
  tone?: TextTone;
  style?: StyleProp<TextStyle>;
}

const LINE_HEIGHT_FACTOR = 1.55;

export function AppText({ variant = 'body', weight, tone = 'text', style, ...rest }: AppTextProps) {
  const { colors } = useTheme();
  const size = fontSizes[variant];
  const resolvedWeight = weight ?? defaultWeight(variant);
  return (
    <Text
      {...rest}
      style={[
        {
          fontFamily: fonts[resolvedWeight],
          fontSize: size,
          lineHeight: Math.round(size * LINE_HEIGHT_FACTOR),
          color: toneColor(tone, colors),
        },
        style,
      ]}
    />
  );
}

function defaultWeight(variant: TextVariant): TextWeight {
  if (variant === 'display' || variant === 'title') return 'bold';
  if (variant === 'heading') return 'semibold';
  return 'regular';
}

function toneColor(tone: TextTone, colors: ColorPalette): string {
  switch (tone) {
    case 'muted':
      return colors.textMuted;
    case 'primary':
      return colors.primary;
    case 'onPrimary':
      return colors.primaryText;
    case 'income':
      return colors.income;
    case 'expense':
      return colors.expense;
    case 'warning':
      return colors.warning;
    case 'danger':
      return colors.danger;
    default:
      return colors.text;
  }
}
