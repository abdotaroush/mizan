import { ScrollView, StyleSheet, View, useWindowDimensions, type ViewStyle } from "react-native";
import { SafeAreaView, type Edge } from "react-native-safe-area-context";
import { useTheme } from "@/core/theme/ThemeProvider";
import { layout, spacing } from "@/core/theme/tokens";

interface Props {
  children: React.ReactNode;
  scroll?: boolean;
  padded?: boolean;
  edges?: Edge[];
  style?: ViewStyle;
  contentStyle?: ViewStyle;
  header?: React.ReactNode;
  /** Vertically centre the content (onboarding, empty screens). */
  center?: boolean;
}

/**
 * Common screen shell.
 *
 * - Applies the top/left/right safe-area insets by default. Screens inside the
 *   tab navigator leave the bottom edge alone because the tab bar already
 *   consumes that inset; modal screens opt into `bottom` explicitly.
 * - Caps content width on tablets so cards do not stretch to 1024px.
 * - Keeps the scroll content padded away from the home indicator / gesture bar.
 */
export function Screen({
  children,
  scroll = true,
  padded = true,
  edges = ["top", "left", "right"],
  style,
  contentStyle,
  header,
  center = false,
}: Props) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const constrained = width >= layout.tabletBreakpoint;

  const content = (
    <View
      style={[
        padded && styles.padded,
        constrained && styles.constrained,
        center && styles.center,
        contentStyle,
      ]}
    >
      {children}
    </View>
  );

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.bg }, style]} edges={edges}>
      {header}
      {scroll ? (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {content}
        </ScrollView>
      ) : (
        <View style={styles.flex}>{content}</View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingBottom: spacing.huge },
  padded: { paddingHorizontal: spacing.lg },
  constrained: { width: "100%", maxWidth: layout.maxContentWidth, alignSelf: "center" },
  center: { flexGrow: 1, justifyContent: "center" },
});
