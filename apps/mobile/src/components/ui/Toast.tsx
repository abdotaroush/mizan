import { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/core/theme/ThemeProvider";
import { elevation, layout, radius, spacing } from "@/core/theme/tokens";
import { useAppStore } from "@/store/appStore";
import { AppText } from "./AppText";

const VISIBLE_MS = 4500;

/**
 * Global, non-blocking snackbar. Used for "deleted — undo" and similar
 * confirmations that should not interrupt navigation with a modal alert.
 */
export function Toast() {
  const toast = useAppStore((s) => s.toast);
  const hideToast = useAppStore((s) => s.hideToast);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(12)).current;

  useEffect(() => {
    if (!toast) return;

    opacity.setValue(0);
    translateY.setValue(12);
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration: 180, useNativeDriver: true }),
    ]).start();

    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(opacity, { toValue: 0, duration: 160, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 8, duration: 160, useNativeDriver: true }),
      ]).start(({ finished }) => {
        if (finished) hideToast();
      });
    }, VISIBLE_MS);

    return () => clearTimeout(timer);
  }, [toast, opacity, translateY, hideToast]);

  if (!toast) return null;

  const runAction = () => {
    const action = toast.onAction;
    hideToast();
    void action?.();
  };

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        {
          // Sit just above the (inset-aware) tab bar. Also fine on modal
          // screens, where it floats above the bottom edge.
          bottom: layout.tabBarHeight + Math.max(insets.bottom, spacing.sm) + spacing.lg,
        },
      ]}
    >
      <Animated.View
        accessibilityLiveRegion="polite"
        style={[
          styles.toast,
          elevation.sheet,
          {
            opacity,
            transform: [{ translateY }],
            backgroundColor: colors.surface,
            borderColor: colors.borderStrong,
            shadowColor: colors.shadow,
          },
        ]}
      >
        <AppText variant="bodySm" style={styles.message} numberOfLines={2}>
          {toast.message}
        </AppText>
        {toast.actionLabel ? (
          <Pressable
            accessibilityRole="button"
            onPress={runAction}
            hitSlop={8}
            style={styles.action}
          >
            <AppText variant="label" style={{ color: colors.primary }}>
              {toast.actionLabel}
            </AppText>
          </Pressable>
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: "absolute",
    left: spacing.lg,
    right: spacing.lg,
    alignItems: "center",
  },
  toast: {
    width: "100%",
    maxWidth: layout.maxContentWidth,
    minHeight: layout.minTouch,
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  message: { flex: 1 },
  action: {
    minHeight: layout.minTouch,
    minWidth: layout.minTouch,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.sm,
  },
});
