"use client";

import { useOfflineNotice } from "@/lib/home/useOnline";
import { t } from "@/lib/i18n/t";

const ICON = {
  /** nuvola barrata: niente rete */
  offline: "M3 3l12 12M6.2 6.6A3.6 3.6 0 0 0 5.4 13.5h7.9M8.3 4.9a3.7 3.7 0 0 1 4.6 2.9 2.9 2.9 0 0 1 2 4.6",
  /** orologio: dati fermi */
  stale: "M9 5.2V9l2.4 1.6M15.5 9a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z",
  /** triangolo con punto esclamativo: caricamento fallito */
  error: "M9 6.8v3.4M9 12.6v.1M7.7 3.3 2.3 12.6a1.5 1.5 0 0 0 1.3 2.2h10.8a1.5 1.5 0 0 0 1.3-2.2L10.3 3.3a1.5 1.5 0 0 0-2.6 0Z",
} as const;

function NoticeIcon({ kind }: { kind: keyof typeof ICON }) {
  return (
    <svg width="16" height="16" viewBox="0 0 18 18" fill="none" aria-hidden className="mt-px shrink-0 text-ink-2">
      <path d={ICON[kind]} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Avviso di stato (design S4): "sei offline", "dati non aggiornati". Icona +
 * testo, col titolo (la parte prima dei due punti) in grassetto. Neutro di
 * proposito: verde/giallo/rosso sono solo il semaforo, e questi avvisi non
 * cambiano il giudizio sul mare.
 */
export function Notice({ kind, text, className = "" }: { kind: "offline" | "stale"; text: string; className?: string }) {
  // ": " e non ":" da solo: "Sei offline dalle 14:32: …" ha i due punti anche nell'ora
  const cut = text.indexOf(": ");
  return (
    <p role="status" className={`flex items-start gap-2 rounded-xl border border-line px-3 py-2 text-caption leading-snug text-ink-2 ${className}`}>
      <NoticeIcon kind={kind} />
      <span>
        {cut > 0 ? (
          <>
            <span className="font-semibold text-ink">{text.slice(0, cut)}</span>
            {text.slice(cut)}
          </>
        ) : (
          text
        )}
      </span>
    </p>
  );
}

/**
 * Caricamento fallito (design S4): dice cosa manca, perché (offline o
 * problema nostro) e offre "Riprova". Il testo tecnico dell'errore non si
 * mostra all'utente: resta in `data-error` per chi ispeziona la pagina.
 * `note`: una riga in più, es. "senza dati niente semaforo".
 */
export function LoadError({
  title,
  detail,
  note,
  compact = false,
  className = "",
}: {
  title: string;
  detail?: string | null;
  note?: string;
  /** Riquadri stretti (legenda della mappa): solo testo e "Riprova". */
  compact?: boolean;
  className?: string;
}) {
  const offline = useOfflineNotice() !== null;
  return (
    <div role="alert" data-error={detail ?? undefined} className={`flex items-start gap-2 text-ink-2 ${compact ? "" : "text-small leading-snug"} ${className}`}>
      {!compact && <NoticeIcon kind={offline ? "offline" : "error"} />}
      <div className="min-w-0">
        <p>
          <span className="font-semibold text-ink">{title}</span>
          {". "}
          {t(offline ? "error.offline" : "error.online")}
          {note ? ` ${note}` : ""}
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-1 font-semibold text-accent underline-offset-2 hover:underline"
        >
          {t("error.retry")}
        </button>
      </div>
    </div>
  );
}
