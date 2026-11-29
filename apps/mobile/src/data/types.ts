import type { BudgetProgress, LocalDate, Period } from '@mizan/shared';

export type TransactionKind = 'income' | 'expense' | 'transfer';
export type CategoryKind = 'expense' | 'income';
export type AccountKind = 'cash' | 'bank' | 'wallet';
export type ThemePreference = 'system' | 'light' | 'dark';
export type DigitStyle = 'latn' | 'arab';

export interface Account {
  id: string;
  name: string;
  kind: AccountKind;
  currency: string;
  openingBalanceMinor: number;
  createdAt: number;
}

export interface AccountWithBalance extends Account {
  balanceMinor: number;
}

export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  icon: string;
  color: string;
  isDefault: boolean;
  sortOrder: number;
}

export interface Transaction {
  id: string;
  kind: TransactionKind;
  amountMinor: number;
  accountId: string;
  transferAccountId: string | null;
  categoryId: string | null;
  occurredOn: LocalDate;
  note: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface TransactionListItem extends Transaction {
  currency: string;
  accountName: string;
  transferAccountName: string | null;
  categoryName: string | null;
  categoryIcon: string | null;
  categoryColor: string | null;
}

export interface NewTransaction {
  kind: TransactionKind;
  amountMinor: number;
  accountId: string;
  transferAccountId?: string | null;
  categoryId?: string | null;
  occurredOn: LocalDate;
  note?: string | null;
}

export type TransactionSort = 'newest' | 'oldest' | 'highest' | 'lowest';

export interface TransactionFilter {
  search?: string;
  kind?: TransactionKind;
  categoryId?: string;
  accountId?: string;
  currency?: string;
  fromDate?: LocalDate;
  toDateExclusive?: LocalDate;
  sort?: TransactionSort;
  limit?: number;
  offset?: number;
}

export interface AppSettings {
  onboarded: boolean;
  mainCurrency: string;
  budgetStartDay: number;
  theme: ThemePreference;
  digits: DigitStyle;
}

export interface CategoryShare {
  categoryId: string;
  name: string;
  icon: string;
  color: string;
  totalMinor: number;
  shareBasisPoints: number;
}

export interface DailyPoint {
  date: LocalDate;
  totalMinor: number;
}

export interface WeeklyPoint {
  weekStart: LocalDate;
  totalMinor: number;
}

export interface CategoryBudgetProgress {
  categoryId: string;
  name: string;
  icon: string;
  color: string;
  progress: BudgetProgress;
}

export interface DashboardData {
  currency: string;
  period: Period;
  today: LocalDate;
  elapsedDays: number;
  daysLeft: number;
  expenseMinor: number;
  incomeMinor: number;
  balanceMinor: number;
  budget: BudgetProgress | null;
  dailyAllowanceMinor: number | null;
  categories: CategoryShare[];
  recent: TransactionListItem[];
  daily: DailyPoint[];
  previousToDateMinor: number;
  changeBasisPoints: number | null;
}

export interface PeriodReport {
  currency: string;
  period: Period;
  isCurrentPeriod: boolean;
  countedDays: number;
  expenseMinor: number;
  incomeMinor: number;
  netMinor: number;
  averageDailyExpenseMinor: number;
  expenseByCategory: CategoryShare[];
  incomeByCategory: CategoryShare[];
  topCategories: CategoryShare[];
  daily: DailyPoint[];
  weekly: WeeklyPoint[];
  previousPeriod: Period;
  previousExpenseMinor: number;
  previousIncomeMinor: number;
  overallBudget: BudgetProgress | null;
  categoryBudgets: CategoryBudgetProgress[];
}

export interface TrendPoint {
  period: Period;
  incomeMinor: number;
  expenseMinor: number;
}

export interface BudgetHistoryEntry {
  period: Period;
  budgetMinor: number | null;
  spentMinor: number;
  status: BudgetProgress['status'] | null;
}

export interface BudgetOverview {
  currency: string;
  period: Period;
  overall: BudgetProgress | null;
  categories: CategoryBudgetProgress[];
  spendingWithoutBudget: CategoryShare[];
  history: BudgetHistoryEntry[];
}
