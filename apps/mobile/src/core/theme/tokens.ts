/**
 * Design tokens for Mizan.
 *
 * The identity is built around "الميزان" (the balance): a calm sand-paper
 * canvas, deep ink text, one confident teal, and a single brass accent used
 * only for the balance indicator. No gradients, no glassmorphism — hairlines,
 * generous spacing and tabular numerals instead.
 */

export type ColorScheme = "light" | "dark";

export interface ThemeColors {
  bg: string;
  bgElevated: string;
  surface: string;
  surfaceMuted: string;
  surfaceSunken: string;
  border: string;
  borderStrong: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  primaryPressed: string;
  primarySoft: string;
  onPrimary: string;
  accent: string;
  accentSoft: string;
  income: string;
  incomeSoft: string;
  expense: string;
  expenseSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  overlay: string;
  shadow: string;
}

export const lightColors: ThemeColors = {
  bg: "#F7F4EE",
  bgElevated: "#FFFDF9",
  surface: "#FFFFFF",
  surfaceMuted: "#F0ECE4",
  surfaceSunken: "#EAE5DB",
  border: "#E3DCD1",
  borderStrong: "#CFC6B7",
  text: "#0E1B1A",
  textSecondary: "#4C5B58",
  textMuted: "#7B8783",
  primary: "#0F6B5F",
  primaryPressed: "#0B5349",
  primarySoft: "#E2EFEB",
  onPrimary: "#FFFFFF",
  accent: "#B07C2F",
  accentSoft: "#F6ECDA",
  income: "#177A62",
  incomeSoft: "#E1F0EB",
  expense: "#B4433A",
  expenseSoft: "#F7E6E3",
  warning: "#9A6414",
  warningSoft: "#FAEEDA",
  danger: "#A82F2F",
  overlay: "rgba(14, 27, 26, 0.42)",
  shadow: "#0E1B1A",
};

export const darkColors: ThemeColors = {
  bg: "#0A1312",
  bgElevated: "#101B1A",
  surface: "#14201E",
  surfaceMuted: "#1A2725",
  surfaceSunken: "#12201E",
  border: "#26332F",
  borderStrong: "#37463F",
  text: "#F2EEE6",
  textSecondary: "#A7B4B0",
  textMuted: "#7C8A86",
  primary: "#43AC97",
  primaryPressed: "#5CBFA9",
  primarySoft: "#12302A",
  onPrimary: "#04100E",
  accent: "#D8A85F",
  accentSoft: "#2A2216",
  income: "#4FBE9A",
  incomeSoft: "#12291F",
  expense: "#E07A6E",
  expenseSoft: "#2E1B19",
  warning: "#DFAF63",
  warningSoft: "#2B2215",
  danger: "#E07070",
  overlay: "rgba(0, 0, 0, 0.62)",
  shadow: "#000000",
};

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 40,
} as const;

export const radius = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
} as const;

export const fontFamily = {
  regular: "IBMPlexSansArabic_400Regular",
  medium: "IBMPlexSansArabic_500Medium",
  semibold: "IBMPlexSansArabic_600SemiBold",
  bold: "IBMPlexSansArabic_700Bold",
} as const;

export type TextVariant =
  | "display"
  | "h1"
  | "h2"
  | "h3"
  | "body"
  | "bodyMedium"
  | "bodySm"
  | "label"
  | "caption"
  | "micro"
  | "amountXl"
  | "amountLg"
  | "amountMd"
  | "amountSm";

export interface TypeStyle {
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  letterSpacing?: number;
}

export const typography: Record<TextVariant, TypeStyle> = {
  display: { fontFamily: fontFamily.bold, fontSize: 32, lineHeight: 42, letterSpacing: -0.4 },
  h1: { fontFamily: fontFamily.bold, fontSize: 26, lineHeight: 36, letterSpacing: -0.3 },
  h2: { fontFamily: fontFamily.semibold, fontSize: 20, lineHeight: 30 },
  h3: { fontFamily: fontFamily.semibold, fontSize: 17, lineHeight: 26 },
  body: { fontFamily: fontFamily.regular, fontSize: 15, lineHeight: 24 },
  bodyMedium: { fontFamily: fontFamily.medium, fontSize: 15, lineHeight: 24 },
  bodySm: { fontFamily: fontFamily.regular, fontSize: 13.5, lineHeight: 21 },
  label: { fontFamily: fontFamily.medium, fontSize: 13, lineHeight: 20 },
  caption: { fontFamily: fontFamily.regular, fontSize: 12, lineHeight: 18 },
  micro: { fontFamily: fontFamily.medium, fontSize: 11, lineHeight: 16 },
  amountXl: { fontFamily: fontFamily.bold, fontSize: 34, lineHeight: 44, letterSpacing: -0.6 },
  amountLg: { fontFamily: fontFamily.semibold, fontSize: 24, lineHeight: 34, letterSpacing: -0.3 },
  amountMd: { fontFamily: fontFamily.semibold, fontSize: 17, lineHeight: 24 },
  amountSm: { fontFamily: fontFamily.medium, fontSize: 14, lineHeight: 20 },
};

export const elevation = {
  card: {
    shadowColor: lightColors.shadow,
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  sheet: {
    shadowColor: lightColors.shadow,
    shadowOpacity: 0.16,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -6 },
    elevation: 12,
  },
  fab: {
    shadowColor: lightColors.shadow,
    shadowOpacity: 0.22,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
} as const;

/**
 * Layout constants shared by screens that need to agree on content width and
 * safe-area behaviour. Keeping these in one place is what stops the phone and
 * tablet layouts from drifting apart (and overflowing their cards).
 */
export const layout = {
  /** Tablet breakpoint — matches the `md` window size class. */
  tabletBreakpoint: 768,
  /** Max width for readable content on tablets. */
  maxContentWidth: 760,
  /** Base height of the bottom tab bar, before the device inset is added. */
  tabBarHeight: 56,
  /** Minimum tappable size (Android guidance is 48dp). */
  minTouch: 48,
} as const;

/** Minimum tappable size (Android guidance is 48dp). */
export const HIT_SLOP = { top: 8, bottom: 8, left: 8, right: 8 } as const;
export const MIN_TOUCH = layout.minTouch;
