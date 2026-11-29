export interface ColorPalette {
  background: string;
  surface: string;
  surfaceMuted: string;
  text: string;
  textMuted: string;
  border: string;
  primary: string;
  primaryText: string;
  primarySoft: string;
  income: string;
  expense: string;
  warning: string;
  danger: string;
  overlay: string;
}

export const lightColors: ColorPalette = {
  background: '#F6F4EF',
  surface: '#FFFFFF',
  surfaceMuted: '#EFECE4',
  text: '#16302B',
  textMuted: '#5B6F6A',
  border: '#E1DDD2',
  primary: '#0F6B5C',
  primaryText: '#FFFFFF',
  primarySoft: '#DDEFEA',
  income: '#1E8A5B',
  expense: '#C8553D',
  warning: '#B77900',
  danger: '#B3261E',
  overlay: 'rgba(10, 20, 18, 0.45)',
};

export const darkColors: ColorPalette = {
  background: '#0E1715',
  surface: '#16231F',
  surfaceMuted: '#1D2D28',
  text: '#EAF2EF',
  textMuted: '#9DB3AD',
  border: '#26382F',
  primary: '#3FBF9F',
  primaryText: '#06221B',
  primarySoft: '#1B3A33',
  income: '#4FD18B',
  expense: '#F0856C',
  warning: '#E8B84A',
  danger: '#F2766E',
  overlay: 'rgba(0, 0, 0, 0.6)',
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 14, lg: 20, pill: 999 } as const;

export const fonts = {
  regular: 'Cairo_400Regular',
  semibold: 'Cairo_600SemiBold',
  bold: 'Cairo_700Bold',
} as const;

export const fontSizes = {
  caption: 12,
  label: 14,
  body: 16,
  heading: 20,
  title: 26,
  display: 38,
} as const;
