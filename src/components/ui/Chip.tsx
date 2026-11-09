import type { ButtonHTMLAttributes, ReactNode } from "react";

/**
 * Scelta rapida a pillola (design S2): un tocco sceglie, `pressed` la mostra
 * scelta. Usata nelle recensioni e nelle segnalazioni.
 */
export function Chip({
  pressed = false,
  className = "",
  type = "button",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { pressed?: boolean }) {
  return (
    <button
      type={type}
      aria-pressed={pressed}
      className={`rounded-full border px-2.5 py-1 text-label font-medium transition-colors disabled:opacity-50 ${
        pressed ? "border-accent bg-line text-ink" : "border-line text-ink-2 hover:text-ink"
      } ${className}`}
      {...rest}
    />
  );
}

/**
 * Etichetta ferma accanto a un dato ("mare piatto", "onda pericolosa").
 * `danger` usa il rosso del semaforo: solo per motivi del rosso, mai altrove.
 */
export function Tag({ tone = "neutral", children }: { tone?: "neutral" | "danger"; children: ReactNode }) {
  return (
    <span
      className={`rounded-md px-1.5 py-0.5 text-label font-medium ${
        tone === "danger" ? "bg-risk-red/15 text-risk-red-ink" : "bg-card-2 text-ink-2"
      }`}
    >
      {children}
    </span>
  );
}
