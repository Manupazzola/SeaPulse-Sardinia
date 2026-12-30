import type { Agreement } from "./modelAgreement";
import type { ForecastReliability } from "./reliability";
import { t } from "@/lib/i18n/t";

/**
 * Indicatore di affidabilità: combina orizzonte e accordo tra modelli in una frase onesta.
 * È un'INFORMAZIONE: semafori e finestre migliori non cambiano.
 *
 *   concordano  accordo buono;
 *   incerta     accordo medio o scarso (decisione dell'autore, 25/10/2026);
 *   orizzonte   meno di due modelli col dato (oltre l'orizzonte di ICON-EU resta solo ECMWF):
 *               si usa solo la distanza nel tempo e la frase lo dice.
 *   parziale    accordo buono, ma manca un modello caduto nell'ultimo giro: concordano in meno,
 *               e la frase dice quale manca (negli altri casi il nome si aggiunge alla frase).
 */
export type ForecastConfidence =
  | { kind: "concordano"; text: string }
  | { kind: "parziale"; text: string }
  | { kind: "incerta"; text: string }
  | { kind: "orizzonte"; text: string };

export function forecastConfidence(
  agreement: Agreement | null,
  reliability: ForecastReliability,
  missing: { names: string[]; left: number } = { names: [], left: 1 },
): ForecastConfidence {
  if (missing.names.length > 0) {
    const names = missing.names.join(", ");
    if (agreement === null) {
      return { kind: "orizzonte", text: missing.left === 0 ? t("confidence.none", { names }) : t("confidence.singleMissing", { names }) };
    }
    if (agreement.level !== "buono") return { kind: "incerta", text: t("confidence.disagreeMissing", { names }) };
    return {
      kind: "parziale",
      text: t("confidence.agreePartial", { count: agreement.models, total: agreement.models + missing.names.length, names }),
    };
  }
  if (agreement === null) {
    return {
      kind: "orizzonte",
      text:
        reliability === "bassa" ? t("confidence.singleFar") : t("confidence.singleNear"),
    };
  }
  if (agreement.level === "buono") return { kind: "concordano", text: t("confidence.agree") };
  return { kind: "incerta", text: t("confidence.disagree") };
}
