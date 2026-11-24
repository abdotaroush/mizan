import { useMemo } from "react";
import { useAppStore } from "@/store/appStore";
import { createFormatter, type Formatter } from "./format";

export function useFormatter(): Formatter {
  const currency = useAppStore((s) => s.settings.currency);
  const numeralStyle = useAppStore((s) => s.settings.numeralStyle);
  return useMemo(() => createFormatter({ currency, numeralStyle }), [currency, numeralStyle]);
}
