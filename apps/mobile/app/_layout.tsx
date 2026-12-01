import "react-native-gesture-handler";

import { useEffect, useState } from "react";
import { I18nManager, Platform, StyleSheet, View } from "react-native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import {
  IBMPlexSansArabic_400Regular,
  IBMPlexSansArabic_500Medium,
  IBMPlexSansArabic_600SemiBold,
  IBMPlexSansArabic_700Bold,
} from "@expo-google-fonts/ibm-plex-sans-arabic";
import { ThemeProvider, useTheme } from "@/core/theme/ThemeProvider";
import { useAppStore } from "@/store/appStore";
import { initDatabase } from "@/db";
import { getSettings } from "@/db/repositories/settings";
import { setRandomProvider } from "@/core/random";
import * as Crypto from "expo-crypto";
import { ErrorState } from "@/components/ui/ErrorState";
import { Toast } from "@/components/ui/Toast";
import { t } from "@/core/i18n/strings";

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

// Mizan is Arabic-first and RTL-native. Force RTL before first render.
if (Platform.OS === "web") {
  const doc = (globalThis as unknown as { document?: { dir?: string; documentElement?: { dir?: string } } }).document;
  if (doc) {
    doc.dir = "rtl";
    if (doc.documentElement) doc.documentElement.dir = "rtl";
  }
} else if (!I18nManager.isRTL) {
  I18nManager.allowRTL(true);
  I18nManager.forceRTL(true);
}

function BootGate({ children }: { children: React.ReactNode }) {
  const { colors, isDark } = useTheme();
  const { ready, setReady, setSettings, bootError, setBootError } = useAppStore();
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setRandomProvider((size) => Crypto.getRandomBytes(size));
        const { db } = await initDatabase();
        const settings = await getSettings(db);
        if (!cancelled) {
          setSettings(settings);
          setReady(true);
        }
      } catch (error) {
        console.error("Mizan boot failed", error);
        if (!cancelled) {
          setBootError(error instanceof Error ? error.message : t.errors.generic);
        }
      } finally {
        if (!cancelled) setBooting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [setBootError, setReady, setSettings]);

  useEffect(() => {
    if (!booting) {
      void SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [booting]);

  if (bootError) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        <StatusBar style={isDark ? "light" : "dark"} />
        <ErrorState title={t.errors.dbInit} message={t.errors.dbInitBody} />
      </View>
    );
  }

  if (booting || !ready) {
    return <View style={[styles.center, { backgroundColor: colors.bg }]} />;
  }

  return <>{children}</>;
}

function RootStack() {
  const { colors, isDark } = useTheme();
  const settings = useAppStore((s) => s.settings);

  return (
    <>
      <StatusBar style={isDark ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
          animation: "slide_from_right",
        }}
      >
        {!settings.onboardingCompleted ? (
          <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
        ) : (
          <Stack.Screen name="(tabs)" />
        )}
        <Stack.Screen
          name="transaction/new"
          options={{ presentation: "modal", animation: "slide_from_bottom" }}
        />
        <Stack.Screen name="transaction/[id]" options={{ presentation: "card" }} />
        <Stack.Screen name="category/index" options={{ presentation: "card" }} />
        <Stack.Screen name="budget/index" options={{ presentation: "card" }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const settings = useAppStore((s) => s.settings);
  const [fontsLoaded, fontError] = useFonts({
    IBMPlexSansArabic_400Regular,
    IBMPlexSansArabic_500Medium,
    IBMPlexSansArabic_600SemiBold,
    IBMPlexSansArabic_700Bold,
  });

  useEffect(() => {
    if (fontError) console.error("Font load failed", fontError);
  }, [fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <GestureHandlerRootView style={styles.flex}>
      <SafeAreaProvider>
        <ThemeProvider preference={settings.theme}>
          <BootGate>
            <RootStack />
            <Toast />
          </BootGate>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
});
