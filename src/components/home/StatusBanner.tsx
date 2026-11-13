"use client";

import { Notice } from "@/components/ui/Notice";
import { useOfflineNotice } from "@/lib/home/useOnline";

/**
 * Avviso sopra la mappa (design S4): "sei offline" oppure "dati non
 * aggiornati da X ore". Uno alla volta: senza rete conta quello, perché non
 * sappiamo più nemmeno se i dati sono vecchi. Solo informativo: semafori e
 * finestre migliori non cambiano. Niente da dire = niente a schermo.
 */
export function StatusBanner({ staleNotice, className = "" }: { staleNotice: string | null; className?: string }) {
  const offline = useOfflineNotice();
  const text = offline ?? staleNotice;
  if (!text) return null;
  return (
    <div className={className}>
      <Notice
        kind={offline ? "offline" : "stale"}
        text={text}
        className="bg-panel/92 shadow-[var(--sp-shadow-float)] backdrop-blur"
      />
    </div>
  );
}
