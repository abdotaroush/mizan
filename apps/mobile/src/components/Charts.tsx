import { StyleSheet, View } from 'react-native';
import { formatPercent } from '../logic/labels';
import { radius, spacing } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { AppText } from './AppText';

export function ProgressBar({
  ratio,
  color,
  height = 10,
}: {
  ratio: number;
  color: string;
  height?: number;
}) {
  const { colors } = useTheme();
  const clamped = Math.max(0, Math.min(1, ratio));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      style={[styles.track, { height, backgroundColor: colors.surfaceMuted }]}
    >
      <View
        style={{
          width: `${clamped * 100}%`,
          height,
          borderRadius: radius.pill,
          backgroundColor: color,
        }}
      />
    </View>
  );
}

export interface BarPoint {
  key: string;
  value: number;
  label?: string;
}

export function BarChart({
  points,
  color,
  height = 120,
  secondary,
  secondaryColor,
}: {
  points: BarPoint[];
  color: string;
  height?: number;
  secondary?: number[];
  secondaryColor?: string;
}) {
  const { colors } = useTheme();
  const maxValue = Math.max(1, ...points.map((point) => point.value), ...(secondary ?? []));
  return (
    <View accessibilityRole="image" accessibilityLabel="رسم بياني">
      <View style={[styles.bars, { height }]}>
        {points.map((point, index) => (
          <View key={point.key} style={styles.barGroup}>
            {secondary ? (
              <View
                style={[
                  styles.bar,
                  {
                    height: barHeight(secondary[index] ?? 0, maxValue, height),
                    backgroundColor: secondaryColor ?? colors.income,
                  },
                ]}
              />
            ) : null}
            <View
              style={[
                styles.bar,
                { height: barHeight(point.value, maxValue, height), backgroundColor: color },
              ]}
            />
          </View>
        ))}
      </View>
      <View style={styles.labels}>
        {points.map((point) => (
          <View key={point.key} style={styles.labelCell}>
            <AppText variant="caption" tone="muted" numberOfLines={1} style={styles.labelText}>
              {point.label ?? ''}
            </AppText>
          </View>
        ))}
      </View>
    </View>
  );
}

export interface ShareRow {
  key: string;
  icon: string;
  name: string;
  amountText: string;
  shareBasisPoints: number;
  color: string;
}

export function ShareBars({ rows, digitStyle }: { rows: ShareRow[]; digitStyle: 'latn' | 'arab' }) {
  return (
    <View style={styles.shareList}>
      {rows.map((row) => (
        <View key={row.key} style={styles.shareRow}>
          <View style={styles.shareHeader}>
            <AppText>{row.icon}</AppText>
            <AppText variant="label" style={styles.flex} numberOfLines={1}>
              {row.name}
            </AppText>
            <AppText variant="label" tone="muted">
              {formatPercent(row.shareBasisPoints, digitStyle)}
            </AppText>
            <AppText variant="label" weight="semibold">
              {row.amountText}
            </AppText>
          </View>
          <ProgressBar ratio={row.shareBasisPoints / 10000} color={row.color} height={8} />
        </View>
      ))}
    </View>
  );
}

function barHeight(value: number, maxValue: number, chartHeight: number): number {
  if (value <= 0) return 2;
  return Math.max(4, Math.round((value / maxValue) * chartHeight));
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  track: { borderRadius: radius.pill, overflow: 'hidden', flexDirection: 'row' },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  barGroup: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 1 },
  bar: { flex: 1, borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  labels: { flexDirection: 'row', gap: 3, marginTop: spacing.xs },
  labelCell: { flex: 1, alignItems: 'center' },
  labelText: { fontSize: 10, lineHeight: 14 },
  shareList: { gap: spacing.md },
  shareRow: { gap: spacing.xs },
  shareHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
