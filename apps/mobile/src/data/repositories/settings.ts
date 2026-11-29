import { getCurrency } from '@mizan/shared';
import type { SqlExecutor } from '../database';
import { DataError } from '../errors';
import type { AppSettings, DigitStyle, ThemePreference } from '../types';

export const DEFAULT_SETTINGS: AppSettings = {
  onboarded: false,
  mainCurrency: 'LYD',
  budgetStartDay: 1,
  theme: 'system',
  digits: 'latn',
};

const THEMES: ThemePreference[] = ['system', 'light', 'dark'];
const DIGIT_STYLES: DigitStyle[] = ['latn', 'arab'];

export function createSettingsRepository(executor: SqlExecutor) {
  return { getAll, set, setMany };

  async function getAll(): Promise<AppSettings> {
    const rows = await executor.all<{ key: string; value: string }>(
      'SELECT key, value FROM settings',
    );
    const stored = new Map(rows.map((row) => [row.key, row.value]));
    return {
      onboarded: stored.get('onboarded') === '1',
      mainCurrency: stored.get('mainCurrency') ?? DEFAULT_SETTINGS.mainCurrency,
      budgetStartDay: parseStartDay(stored.get('budgetStartDay')),
      theme: parseChoice(stored.get('theme'), THEMES, DEFAULT_SETTINGS.theme),
      digits: parseChoice(stored.get('digits'), DIGIT_STYLES, DEFAULT_SETTINGS.digits),
    };
  }

  async function set<Key extends keyof AppSettings>(key: Key, value: AppSettings[Key]) {
    const serialized = serialize(key, value);
    await executor.run(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      [key, serialized],
    );
  }

  async function setMany(values: Partial<AppSettings>) {
    for (const key of Object.keys(values) as (keyof AppSettings)[]) {
      await set(key, values[key] as never);
    }
  }
}

function serialize(key: keyof AppSettings, value: unknown): string {
  switch (key) {
    case 'onboarded':
      return value ? '1' : '0';
    case 'mainCurrency':
      getCurrency(String(value));
      return String(value);
    case 'budgetStartDay':
      if (!Number.isInteger(value) || (value as number) < 1 || (value as number) > 31) {
        throw new DataError('VALIDATION', 'Budget start day must be 1-31');
      }
      return String(value);
    case 'theme':
      return String(parseStrict(value, THEMES));
    case 'digits':
      return String(parseStrict(value, DIGIT_STYLES));
  }
}

function parseStrict<Option extends string>(value: unknown, options: Option[]): Option {
  if (!options.includes(value as Option))
    throw new DataError('VALIDATION', 'Invalid setting value');
  return value as Option;
}

function parseChoice<Option extends string>(
  raw: string | undefined,
  options: Option[],
  fallback: Option,
): Option {
  return options.includes(raw as Option) ? (raw as Option) : fallback;
}

function parseStartDay(raw: string | undefined): number {
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 31
    ? parsed
    : DEFAULT_SETTINGS.budgetStartDay;
}
