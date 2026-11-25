import { ScrollView, StyleSheet, View, useWindowDimensions, type ViewStyle } from "react-native";
import { SafeAreaView, type Edge } from "react-native-safe-area-context";
import { useTheme } from "@/core/theme/ThemeProvider";
import { spacing } from "@/core/theme/tokens";

interface Props {
  children: React.ReactNode;
  scroll?: boolean;
  padded?: boolean;
  edges?: Edge[];
  style?: ViewStyle;
  contentStyle?: ViewStyle;
  header?: React.ReactNode;
}

export function Screen({
  children,
  scroll = true,
  padded = true,
  edges = ["top", "left", "right"],
  style,
  contentStyle,
  header,
}: Props) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const maxWidth = width >= 768 ? 760 : undefined;
  const content = (
    <View style={[padded && styles.padded, maxWidth ? { maxWidth, width: "100%", alignSelf: "center" } : null, contentStyle]}>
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
});
