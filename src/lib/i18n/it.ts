/**
 * Frasi automatiche in italiano (S4, 31/10/2026): una chiave per frase intera,
 * segnaposto `{nome}`. Riviste dall'autore (istruttore): il verde dice
 * "condizioni adatte", MAI "sicuro". L'inglese (Fase 9) andrà in `en.ts` con
 * le stesse chiavi (il tipo `Messages` lo impone).
 *
 * Regole per chi aggiunge o traduce:
 * - frasi intere, mai pezzi da incollare con "+": l'ordine delle parole cambia
 *   da lingua a lingua;
 * - i numeri si passano come numeri: `t()` li scrive con la virgola o il punto
 *   giusti per la lingua (0,8 m in italiano, 0.8 m in inglese).
 */
export const it = {
  // Semaforo della scheda spot
  "risk.verde": "Verde",
  "risk.giallo": "Giallo",
  "risk.rosso": "Rosso",
  "risk.verde.meaning": "condizioni adatte",
  "risk.giallo.meaning": "condizioni al limite",
  "risk.rosso.meaning": "condizioni non adatte",
  "risk.rosso.caution": "Fai attenzione: valuta bene prima di entrare in acqua.",
  "risk.veto": "onda pericolosa",
  // rosso senza pericolo: niente da surfare, stesso testo per Beginner e Surfer (autore, 31/10/2026)
  "risk.nothing.mare_piatto": "mare piatto",
  "risk.nothing.periodo_corto": "periodo troppo corto",
  "risk.cap.correnteForte": "corrente estremamente forte", // testo dell'autore, 29/10/2026

  // Frase riassuntiva: descrive il mare, il giudizio sta nel semaforo
  "summary.flatGlassy": "Mare piatto e a specchio.",
  "summary.flat": "Mare quasi piatto, {wind}.",
  "summary.glassy": "Onda {height} m a specchio, vento quasi assente.",
  "summary.organizzato": "Onda {height} m pulita, {wind}.",
  "summary.parzialmente_organizzato": "Onda {height} m un po' mossa, {wind}.",
  "summary.disordinato": "Onda {height} m disordinata, {wind}.",
  "summary.wind": "vento {speed} kt {direction}",
  "summary.wind.onshoreStrong": "vento {speed} kt onshore forte",
  "summary.wind.onshoreStrongPenalty": "vento {speed} kt onshore forte, che ne penalizza la qualità",
  "summary.wind.offshoreStrong": "vento {speed} kt offshore forte, spinge verso il largo",
  "summary.trend.crescita": "Onda in crescita nelle prossime ore.",
  "summary.trend.calo": "Onda in calo nelle prossime ore.",
  "summary.sky.nuvoloso": "cielo nuvoloso",
  "summary.sky.moltoNuvoloso": "cielo molto nuvoloso",
  "summary.rain.debole": "pioggia debole",
  "summary.rain.moderata": "pioggia moderata",
  "summary.rain.forte": "pioggia forte",
  "summary.sky.one": "{a}.",
  "summary.sky.two": "{a}, {b}.",

  "wind.onshore": "onshore",
  "wind.cross-shore": "cross-shore",
  "wind.offshore": "offshore",

  // Avvisi (non cambiano il semaforo)
  "thunder.what": "Temporale",
  "thunder.whatHail": "Temporale con grandine",
  "thunder.nowSingle": "{what} previsto a quest'ora",
  "thunder.nowUntil": "{what} previsto fino alle {until}",
  "thunder.soonSingle": "{what} in arrivo alle {from}",
  "thunder.soonRange": "{what} in arrivo: {from}–{until}",
  "thunder.advice": "In acqua sei il punto più alto: esci ai primi tuoni.",
  "rain.what": "Pioggia",
  "rain.whatHeavy": "Pioggia forte",
  "rain.whatVeryHeavy": "Pioggia intensa",
  "rain.nowSingle": "{what} prevista a quest'ora",
  "rain.nowUntil": "{what} prevista fino alle {until}",
  "rain.soonSingle": "{what} in arrivo alle {from}",
  "rain.soonRange": "{what} in arrivo: {from}–{until}",

  // Finestre migliori e Top spot
  "windows.none": "Nessuna finestra adatta nei prossimi 7 giorni.",
  "topSpots.none": "Nessuno spot con condizioni adatte ora.",

  // Affidabilità della previsione (informativa)
  "confidence.agree": "I modelli concordano",
  "confidence.disagree": "Previsione incerta: i modelli meteo non concordano",
  "confidence.singleFar": "Previsione incerta: un solo modello, e più lontano guardi più può cambiare",
  "confidence.singleNear": "Un solo modello disponibile: affidabilità in base alla distanza",

  // Freschezza dei dati
  "freshness.moment": "{day} alle {time}",
  "freshness.bulletin": "Bollettino {model} del {moment}",
  "freshness.processed": "Dati elaborati il {moment}",
  "freshness.agoUnderHour": "Ultimo aggiornamento meno di un'ora fa",
  "freshness.agoOne": "Ultimo aggiornamento 1 ora fa",
  "freshness.agoMany": "Ultimo aggiornamento {hours} ore fa",
  "freshness.staleOne":
    "Dati non aggiornati da 1 ora: l'ultimo aggiornamento è del {moment}. Le previsioni possono essere superate.",
  "freshness.staleMany":
    "Dati non aggiornati da {hours} ore: l'ultimo aggiornamento è del {moment}. Le previsioni possono essere superate.",
} as const;

export type MessageKey = keyof typeof it;
/** Forma che ogni lingua deve rispettare: stesse chiavi, testo libero. */
export type Messages = Record<MessageKey, string>;
