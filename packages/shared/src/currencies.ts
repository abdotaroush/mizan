/**
 * Currency metadata. `exponent` is the number of decimal digits used by the
 * currency's minor unit. This must be data, not a hardcoded constant:
 * LYD is quoted in dirhams (1/1000), JPY has no minor unit at all.
 */
export interface Currency {
  readonly code: string;
  /** ISO 4217 exponent (decimal digits). */
  readonly exponent: number;
  /** Arabic display symbol. */
  readonly symbol: string;
  readonly nameAr: string;
  readonly nameEn: string;
}

export const CURRENCIES: readonly Currency[] = [
  { code: "LYD", exponent: 3, symbol: "د.ل", nameAr: "دينار ليبي", nameEn: "Libyan Dinar" },
  { code: "USD", exponent: 2, symbol: "$", nameAr: "دولار أمريكي", nameEn: "US Dollar" },
  { code: "EUR", exponent: 2, symbol: "€", nameAr: "يورو", nameEn: "Euro" },
  { code: "GBP", exponent: 2, symbol: "£", nameAr: "جنيه إسترليني", nameEn: "British Pound" },
  { code: "SAR", exponent: 2, symbol: "ر.س", nameAr: "ريال سعودي", nameEn: "Saudi Riyal" },
  { code: "AED", exponent: 2, symbol: "د.إ", nameAr: "درهم إماراتي", nameEn: "UAE Dirham" },
  { code: "EGP", exponent: 2, symbol: "ج.م", nameAr: "جنيه مصري", nameEn: "Egyptian Pound" },
  { code: "TND", exponent: 3, symbol: "د.ت", nameAr: "دينار تونسي", nameEn: "Tunisian Dinar" },
  { code: "DZD", exponent: 2, symbol: "د.ج", nameAr: "دينار جزائري", nameEn: "Algerian Dinar" },
  { code: "MAD", exponent: 2, symbol: "د.م", nameAr: "درهم مغربي", nameEn: "Moroccan Dirham" },
  { code: "JOD", exponent: 3, symbol: "د.أ", nameAr: "دينار أردني", nameEn: "Jordanian Dinar" },
  { code: "KWD", exponent: 3, symbol: "د.ك", nameAr: "دينار كويتي", nameEn: "Kuwaiti Dinar" },
  { code: "BHD", exponent: 3, symbol: "د.ب", nameAr: "دينار بحريني", nameEn: "Bahraini Dinar" },
  { code: "OMR", exponent: 3, symbol: "ر.ع", nameAr: "ريال عماني", nameEn: "Omani Rial" },
  { code: "QAR", exponent: 2, symbol: "ر.ق", nameAr: "ريال قطري", nameEn: "Qatari Riyal" },
  { code: "IQD", exponent: 3, symbol: "ع.د", nameAr: "دينار عراقي", nameEn: "Iraqi Dinar" },
  { code: "TRY", exponent: 2, symbol: "₺", nameAr: "ليرة تركية", nameEn: "Turkish Lira" },
  { code: "JPY", exponent: 0, symbol: "¥", nameAr: "ين ياباني", nameEn: "Japanese Yen" },
] as const;

export const DEFAULT_CURRENCY_CODE = "LYD";

const CURRENCY_MAP: ReadonlyMap<string, Currency> = new Map(
  CURRENCIES.map((currency) => [currency.code, currency]),
);

export function getCurrency(code: string): Currency {
  const found = CURRENCY_MAP.get(code.toUpperCase());
  if (!found) {
    throw new Error(`Unsupported currency: ${code}`);
  }
  return found;
}

export function getCurrencyOrDefault(code: string | null | undefined): Currency {
  if (!code) return getCurrency(DEFAULT_CURRENCY_CODE);
  return CURRENCY_MAP.get(code.toUpperCase()) ?? getCurrency(DEFAULT_CURRENCY_CODE);
}

export function isSupportedCurrency(code: string): boolean {
  return CURRENCY_MAP.has(code.toUpperCase());
}

export function getCurrencyExponent(code: string): number {
  return getCurrencyOrDefault(code).exponent;
}
