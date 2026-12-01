import { Text, type TextStyle } from "react-native";
import { useTheme } from "@/core/theme/ThemeProvider";
import { typography, type TextVariant } from "@/core/theme/tokens";
import { useFormatter } from "@/core/formatHooks";

interface Props {
  minor: number;
  variant?: TextVariant;
  type?: "expense" | "income" | "neutral";
  showSign?: boolean;
  showSymbol?: boolean;
  style?: TextStyle;
  color?: string;
  /** Truncate instead of wrapping when a row is too narrow. */
  numberOfLines?: number;
  /** Shrink the font on very small devices instead of overflowing. */
  adjustsFontSizeToFit?: boolean;
}

export function AmountText({
  minor,
  variant = "amountMd",
  type = "neutral",
  showSign = false,
  showSymbol = true,
  style,
  color,
  numberOfLines,
  adjustsFontSizeToFit,
}: Props) {
  const { colors } = useTheme();
  const fmt = useFormatter();

  const resolvedColor =
    color ??
    (type === "expense" ? colors.expense : type === "income" ? colors.income : colors.text);

  let text = showSymbol ? fmt.moneyWithSymbol(minor) : fmt.money(minor);
  if (showSign && minor !== 0) {
    text = fmt.signedMoney(minor, type === "expense" ? "out" : "in");
    if (showSymbol) text = `${text} ${fmt.symbol}`;
  }

  return (
    <Text
      numberOfLines={numberOfLines}
      adjustsFontSizeToFit={adjustsFontSizeToFit}
      minimumFontScale={adjustsFontSizeToFit ? 0.75 : undefined}
      style={[
        typography[variant],
        {
          color: resolvedColor,
          writingDirection: "ltr",
          textAlign: "left",
          fontVariant: ["tabular-nums"],
        },
        style,
      ]}
    >
      {text}
    </Text>
  );
}
