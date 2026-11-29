import { formatAmount } from '@mizan/shared';
import type { TransactionListItem } from '../types';

const HEADER = ['date', 'type', 'category', 'account', 'transfer_to', 'amount', 'currency', 'note'];
const FORMULA_PREFIXES = ['=', '+', '-', '@', '\t', '\r'];

export function buildTransactionsCsv(items: TransactionListItem[]): string {
  const lines = [HEADER.join(',')];
  for (const item of items) {
    lines.push(
      [
        item.occurredOn,
        item.kind,
        item.categoryName ?? '',
        item.accountName,
        item.transferAccountName ?? '',
        formatAmount(item.amountMinor, item.currency, { grouping: false }),
        item.currency,
        item.note ?? '',
      ]
        .map(toCsvCell)
        .join(','),
    );
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function toCsvCell(value: string): string {
  const safeValue = FORMULA_PREFIXES.some((prefix) => value.startsWith(prefix))
    ? `'${value}`
    : value;
  const needsQuotes = /[",\r\n]/.test(safeValue);
  return needsQuotes ? `"${safeValue.replace(/"/g, '""')}"` : safeValue;
}
