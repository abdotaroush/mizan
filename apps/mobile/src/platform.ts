import Storage from 'expo-sqlite/kv-store';
import { DevSettings, I18nManager, Platform } from 'react-native';

export type RtlStatus = 'ready' | 'reloading' | 'restart-required';

const RTL_ATTEMPT_KEY = 'rtlAttempted';

export function ensureRtl(): RtlStatus {
  // The web has no native RTL flag to force and no reload dance; set the
  // document direction instead.
  if (Platform.OS === 'web') {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = 'ar';
      document.documentElement.dir = 'rtl';
    }
    return 'ready';
  }

  if (I18nManager.isRTL) {
    Storage.removeItemSync(RTL_ATTEMPT_KEY);
    return 'ready';
  }

  I18nManager.allowRTL(true);
  I18nManager.forceRTL(true);

  if (Storage.getItemSync(RTL_ATTEMPT_KEY) === '1') return 'ready';
  Storage.setItemSync(RTL_ATTEMPT_KEY, '1');

  if (__DEV__) {
    DevSettings.reload();
    return 'reloading';
  }
  return 'restart-required';
}

export const isRtl = () => Platform.OS === 'web' || I18nManager.isRTL;
