import type { Agreement } from "./modelAgreement";
import type { ForecastReliability } from "./reliability";

/**
 * Indicatore di affidabilità: combina orizzonte e accordo tra modelli in una frase onesta.
 * È un'INFORMAZIONE: semafori e finestre migliori non cambiano.
 *
 *   concordano  accordo buono;
 *   incerta     accordo medio o scarso (decisione dell'autore, 25/10/2026);
 *   orizzonte   meno di due modelli col dato (oltre l'orizzonte di ICON-EU resta solo ECMWF):
 *               si usa solo la distanza nel tempo e la frase lo dice.
 */
export type ForecastConfidence =
  | { kind: "concordano"; text: string }
  | { kind: "incerta"; text: string }
  | { kind: "orizzonte"; text: string };

export function forecastConfidence(
  agreement: Agreement | null,
  reliability: ForecastReliability,
): ForecastConfidence {
  if (agreement === null) {
    return {
      kind: "orizzonte",
      text:
        reliability === "bassa"
          ? "Previsione incerta: un solo modello, e più lontano guardi più può cambiare"
          : "Un solo modello disponibile: affidabilità in base alla distanza",
    };
  }
  if (agreement.level === "buono") return { kind: "concordano", text: "I modelli concordano" };
  return { kind: "incerta", text: "Previsione incerta: i modelli meteo non concordano" };
}
