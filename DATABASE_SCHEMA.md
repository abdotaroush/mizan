# DATABASE_SCHEMA — Mizan

## Principles

- SQLite on mobile is the source of truth for MVP.
- Monetary values are `INTEGER` minor units (`amount_minor`), never floats.
- Every user-data table includes sync-ready metadata: `created_at`, `updated_at`, `deleted_at` (where applicable), `sync_status`, `version`.
- IDs are string UUIDv7 values generated client-side.
- Foreign keys are enabled (`PRAGMA foreign_keys=ON`).

## Tables

### `settings` (singleton, id=1)
| Column | Type | Notes |
|---|---|---|
| id | INTEGER PK CHECK id=1 | singleton |
| display_name | TEXT | nullable |
| currency | TEXT NOT NULL | ISO-like code, default LYD |
| theme | TEXT NOT NULL | light/dark/system |
| month_start_day | INTEGER NOT NULL | 1..31 |
| numeral_style | TEXT NOT NULL | latn/arab |
| week_starts_on | INTEGER NOT NULL | 0..6 |
| onboarding_completed | INTEGER NOT NULL | 0/1 |
| created_at/updated_at | TEXT NOT NULL | ISO |

### `accounts`
| Column | Type | Notes |
|---|---|---|
| id | TEXT PK | UUIDv7 |
| name | TEXT NOT NULL | 1..40 |
| type | TEXT NOT NULL | cash/bank/card/wallet/other |
| currency | TEXT NOT NULL | length 3 |
| opening_balance_minor | INTEGER NOT NULL | signed safe range |
| color/icon | TEXT | nullable |
| is_default/is_archived | INTEGER | 0/1 |
| sort_order | INTEGER | |
| created_at/updated_at/deleted_at | TEXT | |
| sync_status/version | TEXT/INTEGER | |

### `categories`
| Column | Type | Notes |
|---|---|---|
| id | TEXT PK | stable for defaults (`cat_food`...) |
| kind | TEXT NOT NULL | expense/income |
| name_ar | TEXT NOT NULL | 1..30 |
| icon | TEXT NOT NULL | icon key |
| color | TEXT NOT NULL | `#RRGGBB` |
| is_system | INTEGER NOT NULL | 0/1 |
| sort_order | INTEGER NOT NULL | |
| is_archived | INTEGER NOT NULL | 0/1 |
| created_at/updated_at/deleted_at | TEXT | |
| sync_status/version | TEXT/INTEGER | |

Unique: `(kind, name_ar) WHERE deleted_at IS NULL`.

### `transactions`
| Column | Type | Notes |
|---|---|---|
| id | TEXT PK | UUIDv7 |
| type | TEXT NOT NULL | expense/income/transfer/refund |
| amount_minor | INTEGER NOT NULL | >0, <=1e15 |
| currency | TEXT NOT NULL | |
| account_id | TEXT NOT NULL FK accounts | source account |
| to_account_id | TEXT FK accounts | transfer target |
| category_id | TEXT FK categories | required for expense/income/refund |
| refund_of_id | TEXT FK transactions | optional traceability |
| occurred_on | TEXT NOT NULL | `YYYY-MM-DD` (local calendar) |
| occurred_at | TEXT NOT NULL | ISO UTC instant |
| note | TEXT | nullable, <=280 |
| is_pending | INTEGER NOT NULL | 0/1 |
| created_at/updated_at/deleted_at | TEXT | |
| sync_status/version | TEXT/INTEGER | |

Checks:
- transfer: has `to_account_id`, different accounts, no category/refund.
- expense/income/refund: has category, no `to_account_id`.
- refund_of_id only for refund.

Indexes:
- `(occurred_on DESC, occurred_at DESC) WHERE deleted_at IS NULL`
- `(category_id, occurred_on) WHERE deleted_at IS NULL`
- `(account_id, occurred_on) WHERE deleted_at IS NULL`
- `(type, occurred_on) WHERE deleted_at IS NULL`

### `budgets`
| Column | Type | Notes |
|---|---|---|
| id | TEXT PK | |
| scope | TEXT NOT NULL | total/category |
| category_id | TEXT FK categories | required for category scope |
| limit_minor | INTEGER NOT NULL | >0 |
| currency | TEXT NOT NULL | |
| period_key | TEXT | `YYYY-MM` or NULL for default recurring budget |
| created_at/updated_at/deleted_at | TEXT | |
| sync_status/version | TEXT/INTEGER | |

Unique active budget: `(scope, IFNULL(category_id,''), IFNULL(period_key,'')) WHERE deleted_at IS NULL`.

### Future tables (schema present / MVP-light)
- `recurring_rules` — frequency, interval, next_due_on, paused; generation job post-MVP.
- `goals` — target/saved minor units; UI post-MVP.

## Integrity rules

- No hard delete for categories with history; archive instead.
- Category name unique per kind among active rows.
- Transaction edits/deletes bump `updated_at`, `version`, set `sync_status=pending`.
- Reports exclude `deleted_at IS NOT NULL` rows.
- Transfers excluded from income/expense totals; included in account balances.
- Refunds reduce net expense and are not income.

## Migration strategy

- `PRAGMA user_version` tracks schema version.
- Migrations run sequentially inside transactions on startup before DB is used.
- Migrations are append-only; never rewrite shipped migrations.
- After migration batch: `PRAGMA foreign_key_check`.
