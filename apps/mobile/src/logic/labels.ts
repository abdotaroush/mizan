import { dayOfWeek, parseLocalDate } from '@mizan/shared';
import type { LocalDate } from '@mizan/shared';

export const MONTH_NAMES = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

export const WEEKDAY_NAMES = [
  'الأحد',
  'الاثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
];
export const WEEKDAY_INITIALS = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'];
export const WEEK_STARTS_ON = 6;

export function toDigitStyle(text: string, digitStyle: 'latn' | 'arab'): string {
  if (digitStyle === 'latn') return text;
  return text.replace(/\d/g, (digit) => '٠١٢٣٤٥٦٧٨٩'[Number(digit)] as string);
}

export function formatDateLabel(date: LocalDate, digitStyle: 'latn' | 'arab'): string {
  const { year, month, day } = parseLocalDate(date);
  return toDigitStyle(`${day} ${MONTH_NAMES[month - 1]} ${year}`, digitStyle);
}

export function formatDayHeading(
  date: LocalDate,
  today: LocalDate,
  digitStyle: 'latn' | 'arab',
): string {
  if (date === today) return 'اليوم';
  const { month, day } = parseLocalDate(date);
  const weekday = WEEKDAY_NAMES[dayOfWeek(date)];
  return toDigitStyle(`${weekday}، ${day} ${MONTH_NAMES[month - 1]}`, digitStyle);
}

export function formatShortDate(date: LocalDate, digitStyle: 'latn' | 'arab'): string {
  const { month, day } = parseLocalDate(date);
  return toDigitStyle(`${day} ${MONTH_NAMES[month - 1]}`, digitStyle);
}

export function formatPeriodLabel(
  start: LocalDate,
  endExclusive: LocalDate,
  digitStyle: 'latn' | 'arab',
): string {
  const startParts = parseLocalDate(start);
  const isCalendarMonth = startParts.day === 1;
  if (isCalendarMonth) {
    return toDigitStyle(`${MONTH_NAMES[startParts.month - 1]} ${startParts.year}`, digitStyle);
  }
  const lastDay = parseLocalDate(endExclusive);
  const endLabel = `${lastDay.day} ${MONTH_NAMES[lastDay.month - 1]}`;
  return toDigitStyle(
    `${startParts.day} ${MONTH_NAMES[startParts.month - 1]} - ${endLabel}`,
    digitStyle,
  );
}

export function formatPercent(basisPoints: number, digitStyle: 'latn' | 'arab'): string {
  const whole = Math.round(basisPoints / 100);
  return toDigitStyle(`${whole}%`, digitStyle);
}

export const ACCOUNT_KIND_LABELS = {
  cash: 'نقدي',
  bank: 'حساب مصرفي',
  wallet: 'محفظة إلكترونية',
} as const;
