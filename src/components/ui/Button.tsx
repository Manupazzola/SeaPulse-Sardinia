import type { ButtonHTMLAttributes } from "react";

/**
 * Bottoni SeaPulse (design S2). Tre pesi, mai di più:
 * - `primary`: l'azione principale del riquadro, piena in accento (una per riquadro);
 * - `secondary`: azione alternativa, solo bordo;
 * - `quiet`: azione minore ("No grazie", "Annulla"), solo testo.
 * Mai i colori del semaforo: un bottone non è un giudizio sul mare.
 */
export type ButtonVariant = "primary" | "secondary" | "quiet";
export type ButtonSize = "md" | "sm";

const BASE =
  "inline-flex items-center justify-center gap-2 text-small transition-colors disabled:opacity-50 disabled:pointer-events-none";

const VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-accent font-semibold text-on-accent hover:bg-accent-hover",
  secondary: "border border-line font-medium text-ink-2 hover:bg-card-2 hover:text-ink",
  quiet: "text-ink-3 hover:text-ink-2",
};

const SIZE: Record<ButtonSize, string> = {
  md: "rounded-xl px-3 py-2.5",
  sm: "rounded-lg px-3 py-1.5",
};

/** Le classi del bottone, anche per un `<Link>` che deve sembrare un bottone. */
export function buttonClass({
  variant = "primary",
  size = "md",
  block = false,
  className = "",
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  className?: string;
} = {}): string {
  return `${BASE} ${VARIANT[variant]} ${SIZE[size]} ${block ? "w-full" : ""} ${className}`.trim();
}

export function Button({
  variant,
  size,
  block,
  className,
  type = "button",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** A tutta larghezza. */
  block?: boolean;
}) {
  return <button type={type} className={buttonClass({ variant, size, block, className })} {...rest} />;
}
