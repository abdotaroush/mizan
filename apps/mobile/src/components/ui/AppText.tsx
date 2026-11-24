import { Text, type TextProps, type TextStyle } from "react-native";
import { useTheme } from "@/core/theme/ThemeProvider";
import { typography, type TextVariant } from "@/core/theme/tokens";

type ColorKey = keyof ReturnType<typeof useTheme>["colors"];

interface Props extends TextProps {
  variant?: TextVariant;
  color?: ColorKey;
  align?: TextStyle["textAlign"];
  weight?: "regular" | "medium" | "semibold" | "bold";
}

export function AppText({
  variant = "body",
  color = "text",
  align,
  weight,
  style,
  ...props
}: Props) {
  const { colors } = useTheme();
  const base = typography[variant];
  const fontFamilyOverride = weight
    ? {
        regular: "IBMPlexSansArabic_400Regular",
        medium: "IBMPlexSansArabic_500Medium",
        semibold: "IBMPlexSansArabic_600SemiBold",
        bold: "IBMPlexSansArabic_700Bold",
      }[weight]
    : undefined;

  return (
    <Text
      {...props}
      style={[
        base,
        { color: colors[color], writingDirection: "rtl" },
        align ? { textAlign: align } : null,
        fontFamilyOverride ? { fontFamily: fontFamilyOverride } : null,
        style,
      ]}
    />
  );
}
