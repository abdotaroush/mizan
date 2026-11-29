import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import type { RefreshControlProps, StyleProp, ViewStyle } from 'react-native';
import type { ReactNode } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Edge } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { isRtl } from '../platform';
import { radius, spacing } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { AppText } from './AppText';
import { Icon } from './Icon';

interface ScreenProps {
  title?: string;
  showBack?: boolean;
  right?: ReactNode;
  scroll?: boolean;
  edges?: Edge[];
  footer?: ReactNode;
  refresh?: { refreshing: boolean; onRefresh: () => void };
  children: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
}

export function Screen({
  title,
  showBack = false,
  right,
  scroll = true,
  edges = ['top'],
  footer,
  refresh,
  children,
  contentStyle,
}: ScreenProps) {
  const { colors } = useTheme();
  const refreshControl: React.ReactElement<RefreshControlProps> | undefined = refresh ? (
    <RefreshControl
      refreshing={refresh.refreshing}
      onRefresh={refresh.onRefresh}
      tintColor={colors.primary}
    />
  ) : undefined;

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.background }]} edges={edges}>
      {title !== undefined || showBack || right ? (
        <Header title={title ?? ''} showBack={showBack} right={right} />
      ) : null}
      {scroll ? (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[styles.content, contentStyle]}
          keyboardShouldPersistTaps="handled"
          refreshControl={refreshControl}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.flex, contentStyle]}>{children}</View>
      )}
      {footer}
    </SafeAreaView>
  );
}

export function Header({
  title,
  showBack,
  right,
}: {
  title: string;
  showBack?: boolean;
  right?: ReactNode;
}) {
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <View style={styles.header}>
      <View style={styles.headerSide}>
        {showBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="رجوع"
            onPress={() => router.back()}
            hitSlop={12}
            style={[
              styles.iconButton,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Icon name={isRtl() ? 'chevron-forward' : 'chevron-back'} color={colors.text} />
          </Pressable>
        ) : null}
      </View>
      <AppText variant="heading" style={styles.headerTitle} numberOfLines={1}>
        {title}
      </AppText>
      <View style={[styles.headerSide, styles.headerEnd]}>{right}</View>
    </View>
  );
}

export function Card({
  children,
  style,
  tone = 'surface',
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  tone?: 'surface' | 'primary' | 'muted';
}) {
  const { colors } = useTheme();
  const background =
    tone === 'primary' ? colors.primary : tone === 'muted' ? colors.surfaceMuted : colors.surface;
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: background,
          borderColor: tone === 'surface' ? colors.border : 'transparent',
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function SectionTitle({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <View style={styles.sectionTitle}>
      <AppText variant="heading">{title}</AppText>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: 120 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    minHeight: 56,
  },
  headerSide: { minWidth: 48 },
  headerEnd: { alignItems: 'flex-end' },
  headerTitle: { flex: 1, textAlign: 'center' },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: { borderRadius: radius.lg, borderWidth: 1, padding: spacing.lg, gap: spacing.md },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
