import type { CategoryKind } from './types';

export interface DefaultCategory {
  name: string;
  kind: CategoryKind;
  icon: string;
  color: string;
}

export const DEFAULT_CATEGORIES: DefaultCategory[] = [
  { name: 'الطعام والمطاعم', kind: 'expense', icon: '🍽️', color: '#E76F51' },
  { name: 'المواصلات', kind: 'expense', icon: '🚗', color: '#2A9D8F' },
  { name: 'التسوق', kind: 'expense', icon: '🛍️', color: '#9B5DE5' },
  { name: 'الفواتير والخدمات', kind: 'expense', icon: '💡', color: '#E9C46A' },
  { name: 'الصحة', kind: 'expense', icon: '💊', color: '#EF476F' },
  { name: 'التعليم', kind: 'expense', icon: '📚', color: '#3A86FF' },
  { name: 'الترفيه', kind: 'expense', icon: '🎬', color: '#F4A261' },
  { name: 'السكن', kind: 'expense', icon: '🏠', color: '#6D597A' },
  { name: 'العناية الشخصية', kind: 'expense', icon: '🧴', color: '#43AA8B' },
  { name: 'أخرى', kind: 'expense', icon: '📦', color: '#8D99AE' },
  { name: 'الراتب', kind: 'income', icon: '💼', color: '#2D936C' },
  { name: 'عمل حر', kind: 'income', icon: '💻', color: '#3A86FF' },
  { name: 'أعمال', kind: 'income', icon: '🏪', color: '#F4A261' },
  { name: 'هدايا', kind: 'income', icon: '🎁', color: '#EF476F' },
  { name: 'مصادر أخرى', kind: 'income', icon: '✨', color: '#8D99AE' },
];
