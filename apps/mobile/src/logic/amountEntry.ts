import { MoneyError, getCurrency, normalizeNumeralInput, parseAmount } from '@mizan/shared';

export type KeypadKey =
  '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.' | 'back' | 'clear';

export function applyKey(current: string, key: KeypadKey, currencyCode: string): string {
  const { exponent } = getCurrency(currencyCode);

  if (key === 'clear') return '';
  if (key === 'back') return current.slice(0, -1);

  if (key === '.') {
    if (exponent === 0 || current.includes('.')) return current;
    return current === '' ? '0.' : `${current}.`;
  }

  const [wholePart = '', fractionPart] = current.split('.');
  if (fractionPart !== undefined) {
    return fractionPart.length >= exponent
      ? current
      : keepIfAllowed(current, current + key, currencyCode);
  }
  if (wholePart === '0') return key === '0' ? current : keepIfAllowed(current, key, currencyCode);
  return keepIfAllowed(current, current + key, currencyCode);
}

export function displayAmountEntry(raw: string, digitStyle: 'latn' | 'arab'): string {
  const text = raw === '' ? '0' : raw;
  const [wholePart = '0', fractionPart] = text.split('.');
  const grouped = wholePart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const joined = fractionPart === undefined ? grouped : `${grouped}.${fractionPart}`;
  if (digitStyle === 'latn') return joined;
  return joined
    .replace(/\d/g, (digit) => '٠١٢٣٤٥٦٧٨٩'[Number(digit)] as string)
    .replace(/\./g, '٫')
    .replace(/,/g, '٬');
}

export function entryFromAmountText(text: string): string {
  const normalized = normalizeNumeralInput(text).replace(/,/g, '');
  return /^\d*\.?\d*$/.test(normalized) ? normalized : '';
}

function keepIfAllowed(current: string, candidate: string, currencyCode: string): string {
  try {
    parseAmount(candidate, currencyCode, { allowZero: true });
    return candidate;
  } catch (error) {
    if (error instanceof MoneyError && error.code === 'OUT_OF_RANGE') return current;
    throw error;
  }
}
