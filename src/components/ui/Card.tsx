import type { HTMLAttributes, ReactNode } from "react";

/**
 * Riquadro base delle schede (design S2): stesso raggio, bordo e spaziatura
 * ovunque, così i pezzi della scheda sembrano un sistema solo.
 * - `default`: dato o informazione;
 * - `accent`: ciò che SeaPulse consiglia (finestre migliori);
 * - `warning`: avviso di attenzione (temporale, pioggia forte). Ambra, mai
 *   rosso: un avviso non cambia il semaforo e non deve sembrarlo.
 */
export type CardTone = "default" | "accent" | "warning";

const TONE: Record<CardTone, string> = {
  default: "border-line bg-card/70",
  accent: "border-accent/50 bg-accent/[0.07]",
  warning: "border-risk-amber/40 bg-risk-amber/10",
};

export function cardClass(tone: CardTone = "default", className = ""): string {
  return `rounded-xl border ${TONE[tone]} ${className}`.trim();
}

export function Card({
  tone = "default",
  as: Tag = "div",
  padded = true,
  className = "",
  children,
  ...rest
}: HTMLAttributes<HTMLElement> & {
  tone?: CardTone;
  as?: "div" | "section";
  /** false = nessuna spaziatura interna (quando il contenuto ha la sua). */
  padded?: boolean;
  children: ReactNode;
}) {
  return (
    <Tag className={cardClass(tone, `${padded ? "px-3 py-2.5" : ""} ${className}`)} {...rest}>
      {children}
    </Tag>
  );
}

/** Titolo di un riquadro: piccolo, maiuscolo, spaziato; l'icona facoltativa sta a sinistra. */
export function SectionTitle({
  children,
  icon,
  tone = "default",
  className = "",
}: {
  children: ReactNode;
  icon?: ReactNode;
  tone?: "default" | "accent";
  className?: string;
}) {
  return (
    <h3
      className={`flex items-center gap-1.5 type-overline font-semibold ${
        tone === "accent" ? "text-accent-soft" : "text-ink-3"
      } ${className}`}
    >
      {icon}
      {children}
    </h3>
  );
}
