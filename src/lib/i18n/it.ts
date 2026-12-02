/**
 * Catalogo dei testi in italiano: la fonte. Prima le frasi automatiche (S4,
 * 31/10/2026, riviste dall'autore, istruttore: il verde dice "condizioni
 * adatte", MAI "sicuro"), poi i testi fissi dell'interfaccia (design S2,
 * 08/11/2026). L'inglese è in `en.ts` con le stesse chiavi (il tipo
 * `Messages` lo impone) ed è ancora spento: v. `LOCALE` in `t.ts`.
 *
 * Regole per chi aggiunge o traduce:
 * - frasi intere, mai pezzi da incollare con "+": l'ordine delle parole cambia
 *   da lingua a lingua;
 * - i numeri si passano come numeri: `t()` li scrive con la virgola o il punto
 *   giusti per la lingua (0,8 m in italiano, 0.8 m in inglese).
 */
export const it = {
  // Nome dell'app (scritta del logo): non si traduce
  "app.name": "SeaPulse",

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
  "risk.cap.correntiRisacca": "Col maestrale si formano correnti di risacca", // frase della scheda di Scivu, 15/11/2026
  // perché il rosso, quando è il vento: testi approvati dall'autore, 12/11/2026
  "risk.reason.windOnshore": "vento forte da mare",
  "risk.reason.windOffshore": "vento forte da terra: ti porta al largo",
  "risk.reason.windCrossShore": "vento forte laterale",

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

  // ---------------------------------------------------------------------------
  // Testi fissi dell'interfaccia (design S2, 08/11/2026). Gli stessi testi che
  // c'erano prima scritti nei componenti, spostati qui senza cambiarli.
  // ---------------------------------------------------------------------------

  // Comuni
  "common.loading": "Carico…",
  "common.loadingData": "Carico i dati…",
  "common.dataUnavailable": "Dati non disponibili",
  "common.noData": "dato non disponibile",

  // Stati di errore e di rete (design S4, 13/11/2026). Il titolo dice cosa manca,
  // queste frasi dicono perché e cosa fare. Mai il testo tecnico dell'errore.
  "error.online": "Non siamo riusciti a caricarli: riprova tra poco.",
  "error.offline": "Sei offline: torna in rete e riprova.",
  "error.retry": "Riprova",
  "error.noLight": "Senza dati non mostriamo nessun semaforo.",
  "offline.since":
    "Sei offline dalle {time}: quello che vedi è stato caricato prima e non si aggiorna finché non torni in rete.",
  "offline.unknown": "Sei offline: quello che vedi è stato caricato prima e non si aggiorna finché non torni in rete.",
  "common.wait": "Un attimo…",
  "common.close": "Chiudi",
  "common.cancel": "Annulla",
  "common.now": "adesso",
  "common.today": "Oggi",
  "common.todayLower": "oggi",
  "common.yesterdayLower": "ieri",
  "common.hourPrev": "Ora precedente",
  "common.hourNext": "Ora successiva",
  "common.sunrise": "Alba {time}",
  "common.sunset": "Tramonto {time}",
  "common.sunriseSunset": "Alba {sunrise} · Tramonto {sunset}",
  "common.italianTime": "{text} (ora italiana)",
  "common.info.open": "Cos'è?",
  "common.info.close": "Chiudi la spiegazione",
  "common.durationMin": "{minutes}min",
  "common.durationH": "{hours}h",
  "common.durationHMin": "{hours}h {minutes}min",

  // Livelli: nomi mostrati (i codici del DB restano principiante/praticante)
  "level.principiante": "Beginner",
  "level.praticante": "Surfer",

  // Pagina principale e mappa
  "home.error.title": "Dati non disponibili",
  "map.loading": "Carico la mappa…",
  "map.layer.wind": "Vento",
  "map.layer.wave": "Mare",
  "map.layer.cloud": "Nuvole",
  "map.layer.rain": "Pioggia",
  "map.layer.loginHint": "· accedi",
  "map.layer.menu": "Livello della mappa",
  "map.layer.current": "Livello mappa: {layer}",
  "map.layer.currentAction": "Livello mappa: {layer}. Tocca per cambiare",
  "legend.cloud": "Nuvole %",
  "legend.rain": "Pioggia mm/h",
  "legend.wind": "Vento kt",
  "legend.wave": "Onda m",
  "legend.loading": "Carico il meteo…",
  "legend.error": "Meteo non disponibile",
  "theme.toggle": "Tema chiaro/scuro: segue il sole, la tua scelta vale fino alla prossima alba o al prossimo tramonto",
  "account.button.user": "Il tuo account",
  "account.button.guest": "Accedi o registrati",
  "geo.question": "Possiamo usare la tua posizione per centrare la mappa sul tuo tratto di costa?",
  "geo.allow": "Consenti",
  "geo.dismiss": "No grazie",
  "slider.open": "Apri lo slider dell'ora",
  "slider.dragHint": "Trascina per scegliere giorno e ora",
  "slider.backToNow": "Torna ad adesso",
  "slider.nowChip": "Adesso",
  "slider.forecast": "Previsione",
  "slider.aria": "Ora della previsione",

  // Top spot
  "topSpots.title": "Top spot",
  "topSpots.loading": "Cerco gli spot migliori…",
  "topSpots.error": "Classifica non disponibile",
  "topSpots.expertsOnly": "· esperti",
  "topSpots.lastsFor": "Resta così per",
  "topSpots.hours": "{hours}h",
  "topSpots.hoursPlus": "{hours}h+",
  "topSpots.favorites": "I tuoi spot",
  "topSpots.favoritesEmpty": "Tocca la stella nella scheda di uno spot per ritrovarlo qui.",
  "topSpots.allIsland": "I migliori dell'isola",
  "topSpots.favoriteAria": "{spot}: {levels}",
  "topSpots.levelColor": "{level} {color}",

  // Scheda spot
  "sheet.kind.surf": "Spot surf",
  "sheet.close": "Chiudi scheda spot",
  "favorites.add": "Aggiungi ai tuoi spot",
  "favorites.remove": "Togli dai tuoi spot",
  "favorites.login": "Accedi per salvare i tuoi spot",
  "favorites.error": "Non sono riuscito a salvarlo: riprova.",
  "sheet.back": "Torna alla scheda spot",
  "sheet.missingHour":
    "Per quest'ora manca un dato del modello: niente semaforo, per non mostrarne uno inventato. Prova un'ora vicina.",
  "sheet.windPhoto.aria": "Apri la vista satellitare del vento",
  "sheet.windPhoto.title": "Vento — apri la vista satellitare",
  "sheet.seaCondition": "Condizione mare",
  "sheet.reviewsAll": "Tutte le recensioni ({count})",
  "sheet.hourly": "Dettaglio orario",
  "sheet.hourly.hint": "ora per ora",
  "sheet.fallback.title": "Modello di riserva.",
  "sheet.reliability": "Affidabilità",
  "sheet.reliability.aria": "Affidabilità {level}",
  "sheet.credits.prefix": "Dati meteo e mare:",
  "sheet.credits.link": "Fonti e licenze",
  "sheet.howWeCalculate": "Come calcoliamo il semaforo →",
  "sheet.session.alreadyActive": "Hai già una sessione in corso a {spot}.",
  "sheet.session.start": "Sto entrando in acqua",
  "reliability.alta": "alta",
  "reliability.media": "media",
  "reliability.bassa": "bassa",

  // Metriche (etichetta → valore → unità → contesto)
  "metric.wave": "Onda",
  "metric.wind": "Vento",
  "metric.energy": "Energia",
  "metric.water": "Acqua",
  "metric.clouds": "Nuvole",
  "metric.rain": "Pioggia",
  "metric.period": "periodo {seconds}s",
  "metric.heavySea": "mare pesante",
  "metric.heavySeaTitle": "Mare pesante",
  "metric.rainInHour": "nell'ora",
  "trend.up": "onda in crescita",
  "trend.down": "onda in calo",

  // Condizione del mare (scheda spot)
  "sea.vetroso": "Glassy",
  "sea.organizzato": "Organizzato",
  "sea.parzialmente_organizzato": "Parz. organizzato",
  "sea.mosso": "Mosso",
  "sea.disordinato": "Disordinato",

  // Muta consigliata
  "wetsuit.lycra": "Lycra",
  "wetsuit.shorty_1_5mm": "Muta 1,5mm",
  "wetsuit.wetsuit_3_2mm": "Muta 3/2mm",
  "wetsuit.wetsuit_4_3mm": "Muta 4/3mm",
  "wetsuit.wetsuit_5_4mm_booties": "Muta 5/4mm + calzari",

  // Lucchetto morbido: cosa si sblocca con un account gratuito
  "lock.cta": "Accedi gratis",
  "lock.aria": "{feature}: disponibile con un account gratuito",
  "lock.cloudsRain.title": "Nuvole e pioggia",
  "lock.cloudsRain.body": "Gratis con un account: accedi per vederle.",

  // Dettaglio orario
  "hourly.subtitle": "Dettaglio ora per ora",
  "hourly.col.time": "Ora",
  "hourly.col.energy": "Energia",
  "hourly.col.wave": "Onda",
  "hourly.col.period": "Per.",
  "hourly.col.wind": "Vento",

  // Vista vento (foto satellitare)
  "windView.subtitle": "Vento",
  "windView.missing": "Dato vento non disponibile al momento.",
  "windView.label": "Vento",
  "windView.from": "da {degrees}°",
  "compass.aria": "Direzione vento: {degrees}°",

  // Finestre migliori
  "windows.loading": "Cerco la finestra migliore…",
  "windows.title": "Finestre migliori",
  "windows.partialDark": "In parte fuori dalle ore di luce",
  "windows.lightFrom": "luce dalle {time}",
  "windows.lightUntil": "luce fino alle {time}",

  // Sessione in acqua e recensione a fine sessione
  "session.inWaterFor": "In acqua da {elapsed}",
  "session.collapse": "Richiudi",
  "session.reviewIntro": "Tutto facoltativo: un tocco per riga. Le tue risposte aiutano a capire se la previsione ci prende.",
  "session.reviewIn": "Tra {minutes} min puoi lasciare una recensione veloce. Chiudendo ora la sessione non viene salvata.",
  "session.close": "Chiudi sessione",
  "session.cancel": "Annulla sessione",
  "review.field.wave": "Onda",
  "review.field.wind": "Vento",
  "review.field.sea": "Mare",
  "review.field.feeling": "Per te com'era?",
  "review.field.conditions": "Condizioni percepite (facoltativo)",
  "review.field.conditionsPlaceholder": "es. onda pulita, poco vento",
  "review.field.crowd": "Affollamento (facoltativo)",
  "review.wave.piatto": "Piatto",
  "review.wave.upTo": "Fino a {max} m",
  "review.wave.range": "{min}–{max} m",
  "review.wave.over": "Oltre {min} m",
  "review.wind.range": "{min}–{max} nodi",
  "review.wind.over": "{min}+ nodi",
  "review.sea.vetroso": "Vetroso",
  "review.sea.organizzato": "Organizzato",
  "review.sea.mosso": "Mosso",
  "review.sea.disordinato": "Disordinato",
  "review.feeling.facile": "Facile",
  "review.feeling.giusta": "Giusta",
  "review.feeling.impegnativa": "Impegnativa",
  "review.feeling.troppo": "Troppo",
  "crowd.poco": "Poco affollato",
  "crowd.normale": "Normale",
  "crowd.affollato": "Affollato",

  // Recensioni pubbliche
  "reviews.preview.title": "Dal mare",
  "reviews.loading": "Carico le recensioni…",
  "reviews.empty": "Ancora nessuna recensione: lasciane una quando chiudi la tua sessione qui.",
  "reviews.subtitle": "Recensioni · {count} in totale",
  "reviews.error": "Recensioni non disponibili",
  "reviews.loadMore": "Carica altre recensioni",
  "reviews.you": "(tu)",
  "reviews.sessions.one": "1 sessione",
  "reviews.sessions.many": "{count} sessioni",
  "reviews.reviews.one": "1 recensione",
  "reviews.reviews.many": "{count} recensioni",
  "reviews.counts": "{first} · {second}",
  "reviews.flagged": "⚠ Utente segnalato più volte",
  "reviews.verified": "✓ sul posto",
  "reviews.verifiedTitle": "Sessione iniziata sul posto (posizione verificata)",
  "reviews.date": "{day}, {time}",
  "reviews.facts.aria": "Condizioni viste",
  "reviews.fact.wave": "Onda {value}",
  "reviews.fact.wind": "Vento {value}",
  "reviews.fact.sea": "Mare {value}",
  "reviews.fact.feeling": "Com'era: {value}",
  "reviews.report": "Segnala",
  "reviews.report.done": "Segnalata, grazie",
  "reviews.report.why": "Perché?",
  "reviews.report.failed": "Non riuscita, riprova:",
  "reviews.reason.falsa": "Falsa o dati inventati",
  "reviews.reason.offensiva": "Offensiva",
  "reviews.reason.spam": "Spam",
  "reviews.reason.altro": "Altro",

  // Accesso e account
  "auth.title.account": "Il tuo account",
  "auth.title.checkEmail": "Controlla la tua email",
  "auth.title.login": "Bentornato",
  "auth.title.signup": "Crea il tuo account",
  "auth.subtitle.login": "Le condizioni dei tuoi spot ti aspettano.",
  "auth.subtitle.signup": "Bastano email e password.",
  "auth.tab.login": "Accedi",
  "auth.tab.signup": "Registrati",
  "auth.google": "Continua con Google",
  "auth.or": "oppure",
  "auth.field.email": "Email",
  "auth.field.password": "Password",
  "auth.password.show": "Mostra password",
  "auth.password.hide": "Nascondi password",
  "auth.submit.login": "Accedi",
  "auth.submit.signup": "Crea account",
  "auth.checkEmail.body": "Ti abbiamo inviato un link di conferma a {email}. Apri il link per attivare l'account, poi torna qui ad accedere.",
  "auth.checkEmail.ok": "Ho capito",
  "auth.error.credentials": "Email o password non corrette.",
  "auth.error.rateLimit": "Troppi tentativi ravvicinati: riprova tra qualche minuto.",
  "auth.error.exists": "Esiste già un account con questa email.",
  "auth.error.weakPassword": "Password troppo debole: usane una più lunga o complessa.",
  "auth.error.signup": "Non sono riuscito a creare l'account. Riprova.",
  "auth.error.google": "Non sono riuscito ad avviare l'accesso con Google. Riprova.",
  "account.photo.change": "Cambia foto",
  "account.photo.changeAria": "Cambia foto profilo",
  "account.photo.remove": "Rimuovi",
  "account.photo.uploadError": "Non sono riuscito a caricare la foto. Prova con un'altra immagine.",
  "account.photo.removeError": "Non sono riuscito a rimuovere la foto. Riprova.",
  "account.diary": "Diario di calibrazione",
  "account.email": "Email",
  "account.myReviews": "Le mie recensioni",
  "account.myReviews.empty": "Nessuna recensione ancora — la lasci quando chiudi una sessione iniziata con \"Sto entrando in acqua\" nella scheda di uno spot.",
  "account.review.hidden": "Nascosta negli spot dopo diverse segnalazioni: la vedi solo tu.",
  "account.logout": "Esci",
  "account.publicName": "Nome nelle recensioni",
  "account.publicName.saving": "Salvo…",
  "account.publicName.saved": "Salvato",
  "account.publicName.error": "Non salvato, riprova",
  "account.anonymous": "Recensioni anonime",
  "account.anonymous.hint": "Negli spot appari come \"Surfista\", senza foto né nome.",
} as const;

export type MessageKey = keyof typeof it;
/** Forma che ogni lingua deve rispettare: stesse chiavi, testo libero. */
export type Messages = Record<MessageKey, string>;
