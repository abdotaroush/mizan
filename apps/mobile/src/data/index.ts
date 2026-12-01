import type { DataDependencies, Database } from './database';
import { createRepositories } from './repositories';
import { createBackupService } from './services/backup';
import { createBudgetOverviewService } from './services/budgetOverview';
import { createCurrencyService } from './services/currency';
import { createDashboardService } from './services/dashboard';
import { createOnboardingService } from './services/onboarding';
import { createReportsService } from './services/reports';

export function createDataLayer(database: Database, dependencies: DataDependencies) {
  return {
    ...createRepositories(database, dependencies),
    dashboard: createDashboardService(database, dependencies),
    reports: createReportsService(database, dependencies),
    budgetOverview: createBudgetOverviewService(database, dependencies),
    onboarding: createOnboardingService(database, dependencies),
    currency: createCurrencyService(database, dependencies),
    backup: createBackupService(database, dependencies),
  };
}

export type DataLayer = ReturnType<typeof createDataLayer>;
