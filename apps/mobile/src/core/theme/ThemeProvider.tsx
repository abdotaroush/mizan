import React, { createContext, useContext, useMemo } from "react";
import { useColorScheme } from "react-native";
import {
  darkColors,
  lightColors,
  type ColorScheme,
  type ThemeColors,
} from "./tokens";

export interface Theme {
  scheme: ColorScheme;
  colors: ThemeColors;
  isDark: boolean;
}

const ThemeContext = createContext<Theme | null>(null);

export interface ThemeProviderProps {
  /** "system" follows the OS. */
  preference: "light" | "dark" | "system";
  children: React.ReactNode;
}

export function ThemeProvider({ preference, children }: ThemeProviderProps) {
  const system = useColorScheme();
  const scheme: ColorScheme =
    preference === "system" ? (system === "dark" ? "dark" : "light") : preference;

  const theme = useMemo<Theme>(
    () => ({
      scheme,
      isDark: scheme === "dark",
      colors: scheme === "dark" ? darkColors : lightColors,
    }),
    [scheme],
  );

  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error("useTheme must be used inside <ThemeProvider>");
  return theme;
}

/** Semantic color for a signed money value. */
export function amountColor(theme: Theme, kind: "expense" | "income" | "neutral"): string {
  if (kind === "expense") return theme.colors.expense;
  if (kind === "income") return theme.colors.income;
  return theme.colors.text;
}
