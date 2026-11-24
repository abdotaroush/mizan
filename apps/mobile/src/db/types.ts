import type { TransactionType } from "@mizan/shared";

export type { TransactionType };

export type NumeralStyle = "latn" | "arab";
export type ThemePreference = "light" | "dark" | "system";
export type SyncStatus = "local" | "pending" | "synced";
export type AccountKind = "cash" | "bank" | "card" | "wallet" | "other";
export type CategoryKind = "expense" | "income";

export interface AppSettings {
  displayName: string | null;
  currency: string;
  theme: ThemePreference;
  monthStartDay: number;
  numeralStyle: NumeralStyle;
  weekStartsOn: number;
  onboardingCompleted: boolean;
  updatedAt: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  displayName: null,
  currency: "LYD",
  theme: "system",
  monthStartDay: 1,
  numeralStyle: "latn",
  weekStartsOn: 0,
  onboardingCompleted: false,
  updatedAt: "1970-01-01T00:00:00.000Z",
};

export interface Account {
  id: string;
  name: string;
  type: AccountKind;
  currency: string;
  openingBalanceMinor: number;
  color: string | null;
  icon: string | null;
  isDefault: boolean;
  isArchived: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface AccountWithBalance extends Account {
  /** opening balance + income + refunds - expenses + transfers in - transfers out */
  balanceMinor: number;
  transactionCount: number;
}

export interface Category {
  id: string;
  kind: CategoryKind;
  nameAr: string;
  icon: string;
  color: string;
  isSystem: boolean;
  isArchived: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryWithUsage extends Category {
  usageCount: number;
  /** Sum of the category's transactions in the trailing 30 days. */
  recentTotalMinor: number;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amountMinor: number;
  currency: string;
  accountId: string;
  toAccountId: string | null;
  categoryId: string | null;
  occurredOn: string;
  occurredAt: string;
  note: string | null;
  isPending: boolean;
  refundOfId: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  syncStatus: SyncStatus;
  version: number;
}

export interface TransactionListItem extends Transaction {
  categoryName: string | null;
  categoryIcon: string | null;
  categoryColor: string | null;
  accountName: string;
  toAccountName: string | null;
}

export interface Budget {
  id: string;
  scope: "total" | "category";
  categoryId: string | null;
  limitMinor: number;
  currency: string;
  /** null = applies to every period (default budget). */
  periodKey: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BudgetProgress {
  budget: Budget;
  spentMinor: number;
  remainingMinor: number;
  /** 0..N (may exceed 100 when over budget). */
  percent: number;
  isOver: boolean;
  categoryName?: string | null;
  categoryColor?: string | null;
  categoryIcon?: string | null;
}

export interface PeriodTotals {
  expenseMinor: number;
  incomeMinor: number;
  refundMinor: number;
  /** expense - refund; what the user actually paid out. */
  netExpenseMinor: number;
  transactionCount: number;
}

export interface CategoryBreakdownItem {
  categoryId: string;
  name: string;
  icon: string;
  color: string;
  totalMinor: number;
  transactionCount: number;
  /** Share of the period's total spend, 0-100. */
  percent: number;
}

export interface DailyPoint {
  date: string;
  totalMinor: number;
  count: number;
}

export interface MonthlyPoint {
  periodKey: string;
  expenseMinor: number;
  incomeMinor: number;
  netExpenseMinor: number;
}

export interface AccountTransferLeg {
  fromAccountId: string;
  toAccountId: string;
  amountMinor: number;
}
