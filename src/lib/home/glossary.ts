/**
 * Spiegazioni "i" dei termini della scheda spot, per chi non conosce il gergo.
 * Numeri e soglie sono gli stessi del motore (supabase/seed.sql,
 * src/lib/engine/*): se cambiano lì, vanno aggiornati anche qui.
 */
export const GLOSSARY = {
  livelli:
    "Due giudizi sugli stessi dati. Beginner usa soglie prudenti: onda ideale tra 0,4 e 0,8 m, oltre 1 m è pericolosa. Surfer è per chi ha esperienza: ideale tra 0,8 e 2 m, oltre 2,5 m pericolosa. Il semaforo mette insieme onda, vento, pulizia dell'onda e periodo.",
  onda: "Altezza dell'onda che arriva davvero allo spot, già corretta per la direzione da cui arriva e per le isole che la riparano. Il periodo sotto è il tempo tra un'onda e l'altra: sotto i 5 s è mare di vento, non surfabile; tra 5 e 8 s onda poco ordinata; da 8 s in su onda lunga, più ordinata e potente.",
  energia:
    "Quanta forza porta l'onda, calcolata da altezza e periodo: a parità di altezza, un periodo più lungo spinge molto di più. Da 1000 kJ in su è mare pesante.",
  vento:
    "Onshore: soffia dal mare verso riva e rovina l'onda. Offshore: da terra verso il mare, tiene l'onda pulita ma, se forte, spinge al largo e rende difficile rientrare. Cross-shore: parallelo alla costa.",
  acqua:
    "Temperatura del mare e muta consigliata: da 26 °C lycra, da 23 °C muta 1,5 mm, da 20 °C muta 3/2, da 15 °C muta 4/3, a 14 °C e sotto muta 5/4 con calzari. È solo l'acqua: con vento forte o aria fredda si sente più freddo.",
  condizioneMare:
    "Quanto è ordinata l'onda, confrontando il vento con la velocità dell'onda: Glassy (quasi senza vento, superficie liscia), Organizzato, Parz. organizzato, Mosso, Disordinato. Descrive la qualità, non la sicurezza.",
  finestre:
    "Blocchi di almeno 2 ore con semaforo verde, al massimo un'ora gialla ai bordi, nelle ore di luce. ☾ = in parte col buio; ↑ ↓ = onda in crescita o in calo.",
  affidabilita:
    "Quanto fidarsi della previsione: alta entro 24 ore, media fino a 3 giorni, bassa oltre. Più lontano guardi, più può cambiare. Se i modelli non concordano non è mai alta, nemmeno a poche ore.",
  accordo:
    "Confronta i modelli meteo sul vento per quest'ora: ICON-2I, ICON-EU ed ECMWF. \"I modelli concordano\" se differiscono al massimo di 4 kt e 30° (sotto i 6 kt la direzione non conta); oltre, \"Previsione incerta\": i modelli non sono d'accordo e la previsione è meno sicura, anche a poche ore. Se un modello non è arrivato nell'ultimo aggiornamento, la frase dice quale. Oltre i 5 giorni resta un modello solo: non si può confrontare e l'affidabilità dipende solo da quanto è lontano il momento. Non cambia il semaforo.",
} as const;

export type GlossaryKey = keyof typeof GLOSSARY;
