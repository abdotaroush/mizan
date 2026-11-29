import { formatAmount } from '@mizan/shared';
import { useCallback } from 'react';
import { useAppSettings } from '../providers/AppProvider';

interface MoneyOptions {
  currency?: string;
  unit?: 'none' | 'symbol';
}

export function useMoney() {
  const settings = useAppSettings();
  return useCallback(
    (minorUnits: number, options: MoneyOptions = {}) => {
      const text = formatAmount(Math.abs(minorUnits), options.currency ?? settings.mainCurrency, {
        digits: settings.digits,
        unit: options.unit ?? 'symbol',
      });
      return minorUnits < 0 ? `\u200E-${text}` : text;
    },
    [settings.mainCurrency, settings.digits],
  );
}
