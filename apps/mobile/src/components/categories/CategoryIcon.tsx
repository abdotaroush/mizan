import { View } from "react-native";
import {
  Baby,
  Car,
  Clapperboard,
  Coffee,
  Dumbbell,
  Ellipsis,
  Fuel,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Laptop,
  Phone,
  Plane,
  Plus,
  Receipt,
  ShoppingBag,
  Sparkles,
  Store,
  Utensils,
  Wallet,
  type LucideIcon,
} from "lucide-react-native";

const ICONS: Record<string, LucideIcon> = {
  utensils: Utensils,
  car: Car,
  "shopping-bag": ShoppingBag,
  receipt: Receipt,
  "heart-pulse": HeartPulse,
  "graduation-cap": GraduationCap,
  clapperboard: Clapperboard,
  home: Home,
  sparkles: Sparkles,
  wallet: Wallet,
  laptop: Laptop,
  store: Store,
  gift: Gift,
  plane: Plane,
  baby: Baby,
  coffee: Coffee,
  fuel: Fuel,
  phone: Phone,
  dumbbell: Dumbbell,
  ellipsis: Ellipsis,
  plus: Plus,
};

export function CategoryIcon({
  icon,
  color,
  size = 40,
}: {
  icon: string;
  color: string;
  size?: number;
}) {
  const Icon = ICONS[icon] ?? Ellipsis;
  const iconSize = Math.round(size * 0.48);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: `${color}18`,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Icon size={iconSize} color={color} strokeWidth={2} />
    </View>
  );
}

export function getCategoryIcon(icon: string): LucideIcon {
  return ICONS[icon] ?? Ellipsis;
}

export const CATEGORY_ICON_KEYS = Object.keys(ICONS);
