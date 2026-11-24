export type CategoryKind = "expense" | "income";

export interface DefaultCategory {
  readonly id: string;
  readonly kind: CategoryKind;
  readonly nameAr: string;
  /** Key resolved to a Lucide icon inside the mobile app. */
  readonly icon: string;
  readonly color: string;
  readonly sortOrder: number;
}

/**
 * System categories are seeded on first launch with stable string ids so the
 * seed is idempotent and existing transactions keep a valid reference.
 * Users may rename / recolor / archive them, but the id never changes.
 */
export const DEFAULT_CATEGORIES: readonly DefaultCategory[] = [
  { id: "cat_food", kind: "expense", nameAr: "طعام ومشروبات", icon: "utensils", color: "#C2703D", sortOrder: 10 },
  { id: "cat_transport", kind: "expense", nameAr: "مواصلات", icon: "car", color: "#3E7C8B", sortOrder: 20 },
  { id: "cat_shopping", kind: "expense", nameAr: "تسوق", icon: "shopping-bag", color: "#A0678F", sortOrder: 30 },
  { id: "cat_bills", kind: "expense", nameAr: "فواتير ومرافق", icon: "receipt", color: "#6E7B3F", sortOrder: 40 },
  { id: "cat_health", kind: "expense", nameAr: "صحة", icon: "heart-pulse", color: "#B1565F", sortOrder: 50 },
  { id: "cat_education", kind: "expense", nameAr: "تعليم", icon: "graduation-cap", color: "#4F6D9C", sortOrder: 60 },
  { id: "cat_entertainment", kind: "expense", nameAr: "ترفيه", icon: "clapperboard", color: "#8C6A3C", sortOrder: 70 },
  { id: "cat_housing", kind: "expense", nameAr: "سكن", icon: "home", color: "#6B6F9C", sortOrder: 80 },
  { id: "cat_personal", kind: "expense", nameAr: "عناية شخصية", icon: "sparkles", color: "#4E8A76", sortOrder: 90 },
  { id: "cat_other_expense", kind: "expense", nameAr: "أخرى", icon: "ellipsis", color: "#7C7C7C", sortOrder: 100 },
  { id: "cat_salary", kind: "income", nameAr: "راتب", icon: "wallet", color: "#2E7D67", sortOrder: 10 },
  { id: "cat_freelance", kind: "income", nameAr: "عمل حر", icon: "laptop", color: "#3E7C8B", sortOrder: 20 },
  { id: "cat_business", kind: "income", nameAr: "أعمال", icon: "store", color: "#4F6D9C", sortOrder: 30 },
  { id: "cat_gift", kind: "income", nameAr: "هدية", icon: "gift", color: "#A0678F", sortOrder: 40 },
  { id: "cat_other_income", kind: "income", nameAr: "دخل آخر", icon: "plus", color: "#7C7C7C", sortOrder: 50 },
] as const;

export const FALLBACK_EXPENSE_CATEGORY_ID = "cat_other_expense";
export const FALLBACK_INCOME_CATEGORY_ID = "cat_other_income";

/** Curated palette offered when the user creates a custom category. */
export const CATEGORY_COLORS: readonly string[] = [
  "#C2703D",
  "#3E7C8B",
  "#A0678F",
  "#6E7B3F",
  "#B1565F",
  "#4F6D9C",
  "#8C6A3C",
  "#6B6F9C",
  "#4E8A76",
  "#2E7D67",
  "#7C7C7C",
  "#A85B4E",
];

/** Icon keys supported by the mobile icon registry. */
export const CATEGORY_ICONS: readonly string[] = [
  "utensils",
  "car",
  "shopping-bag",
  "receipt",
  "heart-pulse",
  "graduation-cap",
  "clapperboard",
  "home",
  "sparkles",
  "wallet",
  "laptop",
  "store",
  "gift",
  "plane",
  "baby",
  "coffee",
  "fuel",
  "phone",
  "dumbbell",
  "ellipsis",
  "plus",
];

export function defaultCategoryIdFor(kind: "expense" | "income"): string {
  return kind === "income" ? FALLBACK_INCOME_CATEGORY_ID : FALLBACK_EXPENSE_CATEGORY_ID;
}
