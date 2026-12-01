import { Text, type TextProps, type TextStyle } from "react-native";
import { useTheme } from "@/core/theme/ThemeProvider";
import { fontFamily, typography, type TextVariant } from "@/core/theme/tokens";

type ColorKey = keyof ReturnType<typeof useTheme>["colors"];

interface Props extends TextProps {
  variant?: TextVariant;
  color?: ColorKey;
  align?: TextStyle["textAlign"];
  weight?: "regular" | "medium" | "semibold" | "bold";
  /**
   * Base writing direction. Arabic copy defaults to RTL; pass "ltr" for
   * machine-ish values such as dates, codes and Latin identifiers so bidi
   * reordering cannot move punctuation to the wrong side.
   */
  direction?: "rtl" | "ltr" | "auto";
}

export function AppText({
  variant = "body",
  color = "text",
  align,
  weight,
  direction = "rtl",
  style,
  ...props
}: Props) {
  const { colors } = useTheme();
  const base = typography[variant];
  const fontFamilyOverride = weight ? fontFamily[weight] : undefined;

  return (
    <Text
      {...props}
      style={[
        base,
        { color: colors[color], writingDirection: direction },
        align ? { textAlign: align } : null,
        fontFamilyOverride ? { fontFamily: fontFamilyOverride } : null,
        style,
      ]}
    />
  );
}
