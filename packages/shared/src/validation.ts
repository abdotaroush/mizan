/**
 * Shared validation schemas (zod v4).
 *
 * These double as: form validation on the client, DTO validation on the API,
 * and the single source of truth for domain invariants. Anything that must be
 * true of a transaction lives here so the rule cannot drift between the two
 * runtimes.
 */
import { z } from "zod";
import { MAX_AMOUNT_MINOR, MAX_AMOUNT_DIGITS } from "./money";
import { isValidISODate, isValidMonthKey } from "./date";
import { isSupportedCurrency } from "./currencies";

/**
 * `refund` is an explicit money-inflow that belongs to an *expense* category.
 * Modelling it as its own type (instead of a negative expense or a plain
 * income row) keeps spend totals correct: expenses in a category are net of
 * refunds in that category, and refunds never pollute income statistics.
 */
export const transactionTypeSchema = z.enum(["expense", "income", "transfer", "refund"]);
export type TransactionType = z.infer<typeof transactionTypeSchema>;

/** Types that carry a category and affect spending/income stats. */
export type CategorizedTransactionType = "expense" | "income" | "refund";

export const categoryKindSchema = z.enum(["expense", "income"]);
export type CategoryKindDTO = z.infer<typeof categoryKindSchema>;

export const idSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/, "معرّف غير صالح");

export const amountMinorSchema = z
  .number()
  .int("المبلغ يجب أن يكون عددًا صحيحًا بالوحدة الصغرى")
  .positive("المبلغ يجب أن يكون أكبر من صفر")
  .max(MAX_AMOUNT_MINOR, "المبلغ أكبر من الحد المسموح")
  .refine((v) => Number.isSafeInteger(v), "المبلغ خارج النطاق الآمن");

/** Rough upper bound on a single amount entered by a human, in major units. */
export const MAX_MAJOR_AMOUNT = 10 ** MAX_AMOUNT_DIGITS;

export const currencySchema = z
  .string()
  .length(3)
  .transform((v) => v.toUpperCase())
  .refine(isSupportedCurrency, "عملة غير مدعومة");

export const isoDateSchema = z
  .string()
  .refine(isValidISODate, "تاريخ غير صالح (YYYY-MM-DD)");

export const monthKeySchema = z
  .string()
  .refine(isValidMonthKey, "شهر غير صالح (YYYY-MM)");

export const isoDateTimeSchema = z.string().datetime({ offset: true });

export const noteSchema = z
  .string()
  .trim()
  .max(280, "الوصف طويل جدًا (280 حرفًا كحد أقصى)");

/** One role for the optional text fields: empty string is normalized to null. */
const optionalNote = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((v) => {
    if (v === null || v === undefined) return null;
    const trimmed = v.trim();
    return trimmed.length === 0 ? null : trimmed;
  })
  .pipe(z.union([noteSchema, z.null()]));

export const transactionDraftSchema = z
  .object({
    type: transactionTypeSchema,
    amountMinor: amountMinorSchema,
    currency: currencySchema,
    accountId: idSchema,
    /** Required for transfers, forbidden otherwise. */
    toAccountId: z.union([idSchema, z.null()]).optional(),
    /** Required for expense/income/refund, forbidden for transfers. */
    categoryId: z.union([idSchema, z.null()]).optional(),
    /** Original expense this row refunds (traceability only). */
    refundOfId: z.union([idSchema, z.null()]).optional(),
    occurredOn: isoDateSchema,
    /** UTC instant, used for ordering. Defaults to now on the client. */
    occurredAt: isoDateTimeSchema.optional(),
    note: optionalNote.optional(),
  })
  .superRefine((value, ctx) => {
    if (value.type === "transfer") {
      if (!value.toAccountId) {
        ctx.addIssue({
          code: "custom",
          path: ["toAccountId"],
          message: "اختر الحساب المُحوَّل إليه",
        });
      } else if (value.toAccountId === value.accountId) {
        ctx.addIssue({
          code: "custom",
          path: ["toAccountId"],
          message: "لا يمكن التحويل إلى نفس الحساب",
        });
      }
      if (value.categoryId) {
        ctx.addIssue({
          code: "custom",
          path: ["categoryId"],
          message: "التحويلات لا تحمل تصنيفًا",
        });
      }
      if (value.refundOfId) {
        ctx.addIssue({
          code: "custom",
          path: ["refundOfId"],
          message: "حقل الاسترداد خاص بعمليات الاسترداد",
        });
      }
      return;
    }

    if (!value.categoryId) {
      ctx.addIssue({ code: "custom", path: ["categoryId"], message: "اختر تصنيفًا" });
    }
    if (value.toAccountId) {
      ctx.addIssue({
        code: "custom",
        path: ["toAccountId"],
        message: "حقل الحساب المستقبِل خاص بالتحويلات",
      });
    }
    if (value.refundOfId && value.type !== "refund") {
      ctx.addIssue({
        code: "custom",
        path: ["refundOfId"],
        message: "حقل الاسترداد خاص بعمليات الاسترداد",
      });
    }
  });

export type TransactionDraftInput = z.input<typeof transactionDraftSchema>;
export type TransactionDraft = z.output<typeof transactionDraftSchema>;

export const accountTypeSchema = z.enum(["cash", "bank", "card", "wallet", "other"]);
export type AccountType = z.infer<typeof accountTypeSchema>;

export const accountInputSchema = z.object({
  name: z.string().trim().min(1, "أدخل اسم الحساب").max(40, "الاسم طويل جدًا"),
  type: accountTypeSchema,
  currency: currencySchema,
  openingBalanceMinor: z
    .number()
    .int()
    .refine((v) => Number.isSafeInteger(v) && Math.abs(v) <= MAX_AMOUNT_MINOR, "قيمة غير صالحة")
    .default(0),
  color: z.string().max(16).optional(),
  icon: z.string().max(32).optional(),
});
export type AccountInput = z.infer<typeof accountInputSchema>;

export const categoryInputSchema = z.object({
  kind: categoryKindSchema,
  nameAr: z.string().trim().min(1, "أدخل اسم التصنيف").max(30, "الاسم طويل جدًا"),
  icon: z.string().trim().min(1).max(32).default("ellipsis"),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "لون غير صالح")
    .default("#7C7C7C"),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
});
export type CategoryInput = z.infer<typeof categoryInputSchema>;

export const budgetScopeSchema = z.enum(["total", "category"]);

export const budgetInputSchema = z
  .object({
    scope: budgetScopeSchema,
    categoryId: z.union([idSchema, z.null()]).optional(),
    limitMinor: amountMinorSchema,
    currency: currencySchema,
    /** "YYYY-MM" the budget applies to; null/undefined = every month (default). */
    periodKey: z.union([monthKeySchema, z.null()]).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.scope === "category" && !value.categoryId) {
      ctx.addIssue({ code: "custom", path: ["categoryId"], message: "اختر تصنيفًا" });
    }
    if (value.scope === "total" && value.categoryId) {
      ctx.addIssue({
        code: "custom",
        path: ["categoryId"],
        message: "الميزانية الكلية لا ترتبط بتصنيف",
      });
    }
  });
export type BudgetInput = z.infer<typeof budgetInputSchema>;

export const themePreferenceSchema = z.enum(["light", "dark", "system"]);
export type ThemePreference = z.infer<typeof themePreferenceSchema>;

export const settingsInputSchema = z.object({
  displayName: z.string().trim().max(40).optional(),
  currency: currencySchema.optional(),
  theme: themePreferenceSchema.optional(),
  /** Day of month a budget period starts on (1-28 recommended). */
  monthStartDay: z.number().int().min(1).max(31).optional(),
  /** Emit ASCII digits. Arabic-Indic is available for users who prefer it. */
  numeralStyle: z.enum(["latn", "arab"]).optional(),
  weekStartsOn: z.number().int().min(0).max(6).optional(),
});
export type SettingsInput = z.infer<typeof settingsInputSchema>;

// ---------------------------------------------------------------------------
// Auth / API contracts
// ---------------------------------------------------------------------------

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(190)
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "بريد إلكتروني غير صالح");

export const passwordSchema = z
  .string()
  .min(10, "كلمة المرور يجب أن تكون 10 أحرف على الأقل")
  .max(128, "كلمة المرور طويلة جدًا");

export const registerInputSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  displayName: z.string().trim().min(1).max(40).optional(),
});
export type RegisterInput = z.infer<typeof registerInputSchema>;

export const loginInputSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});
export type LoginInput = z.infer<typeof loginInputSchema>;

export const refreshInputSchema = z.object({
  refreshToken: z.string().min(20).max(512),
});
export type RefreshInput = z.infer<typeof refreshInputSchema>;

export const apiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional(),
    requestId: z.string().optional(),
  }),
});
export type ApiErrorBody = z.infer<typeof apiErrorSchema>;

export const authTokensSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  /** Access token lifetime in seconds. */
  expiresIn: z.number().int().positive(),
});
export type AuthTokens = z.infer<typeof authTokensSchema>;

export const userProfileSchema = z.object({
  id: z.string(),
  email: z.string(),
  displayName: z.string().nullable(),
  createdAt: z.string(),
  emailVerified: z.boolean(),
});
export type UserProfile = z.infer<typeof userProfileSchema>;

export const authResponseSchema = z.object({
  user: userProfileSchema,
  tokens: authTokensSchema,
});
export type AuthResponse = z.infer<typeof authResponseSchema>;

/** Error codes shared by API and client so messages can be localized once. */
export const API_ERROR_CODES = [
  "VALIDATION_ERROR",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "RATE_LIMITED",
  "INTERNAL_ERROR",
  "SERVICE_UNAVAILABLE",
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];
