import type { RiskColor } from "@/lib/supabase/enums";
import { t } from "@/lib/i18n/t";

/**
 * Simbolo del semaforo: il colore non è mai da solo. Per chi non distingue
 * verde e rosso (deuteranopia, la più comune) i tre stati si leggono dalla
 * forma: ✓ adatto, ! al limite, ✕ non adatto.
 */
export const RISK_SYMBOL: Record<RiskColor, string> = { verde: "✓", giallo: "!", rosso: "✕" };

const RISK_FILL: Record<RiskColor, string> = {
  verde: "var(--color-risk-green)",
  giallo: "var(--color-risk-amber)",
  rosso: "var(--color-risk-red)",
};

const SIZE = {
  md: "h-5 w-5 text-label",
  sm: "h-4 w-4 text-micro",
} as const;

/**
 * Pallino del semaforo (design S4): UNICO posto dove il colore del rischio è
 * un fondo pieno, sempre col suo simbolo sopra (`guards.test.ts` lo impone).
 * `labelled`: il pallino sta da solo, senza la parola "Verde/Giallo/Rosso"
 * accanto, e la dice al lettore di schermo; altrimenti è decorativo.
 */
export function RiskDot({
  color,
  size = "md",
  labelled = false,
}: {
  color: RiskColor;
  size?: keyof typeof SIZE;
  labelled?: boolean;
}) {
  const a11y = labelled ? ({ role: "img", "aria-label": t(`risk.${color}`), title: t(`risk.${color}`) } as const) : ({ "aria-hidden": true } as const);
  return (
    <span
      {...a11y}
      className={`flex shrink-0 items-center justify-center rounded-full font-bold leading-none text-on-risk ${SIZE[size]}`}
      style={{ backgroundColor: RISK_FILL[color] }}
    >
      {RISK_SYMBOL[color]}
    </span>
  );
}
