import type { Database, Queryable, SqlValue } from "../driver";
import type { AppSettings } from "../types";
import { DEFAULT_SETTINGS } from "../types";

interface SettingsRow {
  displayName: string | null;
  currency: string;
  theme: "light" | "dark" | "system";
  monthStartDay: number;
  numeralStyle: "latn" | "arab";
  weekStartsOn: number;
  onboardingCompleted: number;
  updatedAt: string;
}

export async function getSettings(db: Queryable): Promise<AppSettings> {
  const row = await db.get<SettingsRow>(
    `SELECT display_name AS displayName, currency, theme, month_start_day AS monthStartDay,
            numeral_style AS numeralStyle, week_starts_on AS weekStartsOn,
            onboarding_completed AS onboardingCompleted, updated_at AS updatedAt
     FROM settings WHERE id = 1`,
  );
  if (!row) return DEFAULT_SETTINGS;
  return {
    displayName: row.displayName,
    currency: row.currency,
    theme: row.theme,
    monthStartDay: row.monthStartDay,
    numeralStyle: row.numeralStyle,
    weekStartsOn: row.weekStartsOn,
    onboardingCompleted: row.onboardingCompleted === 1,
    updatedAt: row.updatedAt,
  };
}

export type SettingsPatch = Partial<Omit<AppSettings, "updatedAt">>;

export async function updateSettings(
  db: Database,
  patch: SettingsPatch,
  now: string = new Date().toISOString(),
): Promise<AppSettings> {
  const current = await getSettings(db);
  const next = { ...current, ...patch };

  const columns: string[] = [];
  const params: SqlValue[] = [];
  const assign = (column: string, value: SqlValue) => {
    columns.push(`${column} = ?`);
    params.push(value);
  };

  if (patch.displayName !== undefined) assign("display_name", next.displayName);
  if (patch.currency !== undefined) assign("currency", next.currency);
  if (patch.theme !== undefined) assign("theme", next.theme);
  if (patch.monthStartDay !== undefined) assign("month_start_day", next.monthStartDay);
  if (patch.numeralStyle !== undefined) assign("numeral_style", next.numeralStyle);
  if (patch.weekStartsOn !== undefined) assign("week_starts_on", next.weekStartsOn);
  if (patch.onboardingCompleted !== undefined) {
    assign("onboarding_completed", next.onboardingCompleted ? 1 : 0);
  }

  if (columns.length > 0) {
    assign("updated_at", now);
    await db.run(`UPDATE settings SET ${columns.join(", ")} WHERE id = 1`, params);
  }

  return getSettings(db);
}
