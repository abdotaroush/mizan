import Storage from 'expo-sqlite/kv-store';
import { DevSettings, I18nManager } from 'react-native';

export type RtlStatus = 'ready' | 'reloading' | 'restart-required';

const RTL_ATTEMPT_KEY = 'rtlAttempted';

export function ensureRtl(): RtlStatus {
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

export const isRtl = () => I18nManager.isRTL;
