import { Cairo_400Regular, Cairo_600SemiBold, Cairo_700Bold } from '@expo-google-fonts/cairo';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppText } from '../src/components/AppText';
import { Button } from '../src/components/Controls';
import { ErrorState, LoadingState } from '../src/components/Feedback';
import { ensureRtl } from '../src/platform';
import { AppProvider, useAppSettings, useAppState } from '../src/providers/AppProvider';
import { ThemeProvider, useTheme } from '../src/theme/ThemeProvider';
import { spacing } from '../src/theme/tokens';

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Cairo_400Regular, Cairo_600SemiBold, Cairo_700Bold });
  const [rtlStatus] = useState(ensureRtl);
  const fontsReady = fontsLoaded || fontError !== null;

  useEffect(() => {
    if (fontsReady) SplashScreen.hideAsync();
  }, [fontsReady]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') queryClient.invalidateQueries();
    });
    return () => subscription.remove();
  }, []);

  if (!fontsReady || rtlStatus === 'reloading') return null;

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AppProvider>
          <Gate restartRequired={rtlStatus === 'restart-required'} />
        </AppProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

function Gate({ restartRequired }: { restartRequired: boolean }) {
  const settings = useAppSettings();
  return (
    <ThemeProvider preference={settings.theme}>
      <GateContent restartRequired={restartRequired} />
    </ThemeProvider>
  );
}

function GateContent({ restartRequired }: { restartRequired: boolean }) {
  const { colors, isDark } = useTheme();
  const state = useAppState();
  const settings = useAppSettings();
  const [noticeDismissed, setNoticeDismissed] = useState(false);

  if (restartRequired && !noticeDismissed) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <AppText variant="title">ميزان</AppText>
        <AppText style={styles.centerText}>
          تم تفعيل الاتجاه من اليمين إلى اليسار. أغلق التطبيق وافتحه مرة واحدة ليظهر بالشكل الصحيح.
        </AppText>
        <Button label="متابعة" onPress={() => setNoticeDismissed(true)} />
      </View>
    );
  }
  if (state.status === 'loading') {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <LoadingState />
      </View>
    );
  }
  if (state.status === 'error') {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ErrorState message="تعذر فتح قاعدة البيانات على هذا الجهاز." onRetry={state.retry} />
        <AppText variant="caption" tone="muted" style={styles.centerText}>
          {state.message}
        </AppText>
      </View>
    );
  }

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
      >
        <Stack.Protected guard={!settings.onboarded}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Protected guard={settings.onboarded}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="add" options={{ presentation: 'modal' }} />
          <Stack.Screen name="transaction/[id]" />
          <Stack.Screen name="categories" />
          <Stack.Screen name="accounts" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    padding: spacing.xl,
  },
  centerText: { textAlign: 'center' },
});
