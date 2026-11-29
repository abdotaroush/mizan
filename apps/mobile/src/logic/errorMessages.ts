import { DateError, MoneyError } from '@mizan/shared';
import { DataError } from '../data/errors';

const MONEY_MESSAGES: Record<string, string> = {
  INVALID_AMOUNT: 'المبلغ غير صالح.',
  NOT_POSITIVE: 'يجب أن يكون المبلغ أكبر من صفر.',
  TOO_MANY_DECIMALS: 'عدد الخانات العشرية أكبر من المسموح للعملة.',
  OUT_OF_RANGE: 'المبلغ كبير جدًا.',
  OVERFLOW: 'المبلغ كبير جدًا.',
  UNKNOWN_CURRENCY: 'العملة غير مدعومة.',
};

const DATA_MESSAGES: Record<string, string> = {
  VALIDATION: 'البيانات المدخلة غير صالحة.',
  NOT_FOUND: 'العنصر غير موجود، ربما تم حذفه.',
  CONFLICT: 'لا يمكن تنفيذ العملية بسبب تعارض مع بيانات موجودة.',
  BACKUP_INVALID: 'ملف النسخة الاحتياطية غير صالح أو تالف.',
};

export function describeError(error: unknown): string {
  if (error instanceof MoneyError) return MONEY_MESSAGES[error.code] ?? 'المبلغ غير صالح.';
  if (error instanceof DateError) return 'التاريخ غير صالح.';
  if (error instanceof DataError) return DATA_MESSAGES[error.code] ?? 'حدث خطأ غير متوقع.';
  return 'حدث خطأ غير متوقع. حاول مرة أخرى.';
}
