# SeaPulse — Project Brief (v3, finale)

## Cos'è
Web app (Next.js, PWA) che calcola il rischio E la surfabilità meteo-mare per surf, kayak e SUP in Sardegna, con un motore tarato sull'esperienza reale di un istruttore marittimo/tecnico.

Target: 16-35 anni, uso mobile-first "da spiaggia/macchina". Business: prodotto e trazione prima, monetizzazione dopo (nessun pagamento né pubblicità nel primo sviluppo).

---

## Stack tecnico
Next.js · MapLibre GL · Open-Meteo Marine+Weather API (gratuite) · Supabase (DB/Auth) · Vercel (Hobby) · PWA (Capacitor in futuro se serve store). Account Supabase, Vercel, GitHub già creati. Costi iniziali vicino a zero.

---

## HOME

```
┌─────────────────────────────┐
│      MAPPA SARDEGNA          │
│  4 macro-zone (Nord/Sud/     │
│  Est/Ovest) colorate per     │
│  intensità vento pura        │
│  nell'ora dello slider       │
│  (marker spot precisi        │
│  dentro le zone)             │
├─────────────────────────────┤
│  ◀── ●───────────────── ▶    │  slider 0-72h, passo orario
├─────────────────────────────┤
│  [Surf] [Kayak] [SUP]        │  selettore sport, fisso
└─────────────────────────────┘
```

- Slider vento: 0-72 ore, colora le 4 zone per **intensità pura** del vento (non favorevole/sfavorevole — quel giudizio si vede solo aprendo lo spot). Riusa i dati vento già previsti per le 4 zone, nessuna nuova infrastruttura
- Mappa centrata/zoomata automaticamente sulla posizione utente (richiedere permesso con spiegazione del perché; mostrare mappa "scheletro" durante il caricamento, mai schermo vuoto)
- Selettore sport filtra i marker; l'app ricorda l'ultimo sport scelto tra le sessioni

---

## SCHEDA SPOT (bottom sheet al tap su un marker)

**Sempre visibile, senza altri tap** (lettura in 5 secondi):
```
🟢 Semaforo (+ simbolo ✓/!/✕ per accessibilità daltonici)
Vento — velocità + direzione (onshore/cross-shore/offshore)
Altezza onda
Periodo onda            ← importante, va vicino all'altezza
Energia/potenza del mare (kJ)
Temperatura acqua (GRATUITA, nessun gate login)
Indicatore affidabilità previsione (pallini pieni/vuoti)
Box "Condizione mare" (vetroso/organizzato/parz.organizzato/mosso/disordinato)
Frase riassuntiva automatica (vedi template sotto)
Countdown al prossimo aggiornamento bollettino
```

**Dietro un tap, in vista/finestra separata:**
```
Dettaglio orario (ogni 3h) con frecce trend (onda in crescita/calo)
Bussola 0-360° sovrapposta a immagine satellitare dello spot, freccia vento in tempo reale
```

**Micro-spiegazioni**: icona "i" a fianco dei termini tecnici (cross-shore, periodo, swell) apre un box inline con animazione, spiegazione in una frase, tono diretto ed essenziale — mai un'intestazione tipo "perché è verde", la spiegazione è integrata nella frase.

**Spot segreti**: Marritza e Lu Bagnu Right Side hanno `visibility: nascosto` — marker non visibile a zoom generale, compare solo zoomando sulla loro zona di costa specifica. Nessun sistema di inviti/account, meccanismo puramente geografico basato sullo zoom.

**Webcam**: link esterno (mai embed) a webcam pubbliche nelle vicinanze dello spot (non solo sul punto esatto, anche dintorni), dove disponibili. Schema: `webcam_url`, `webcam_fonte`.

**Top 3 per zona**: classifica dei 3 spot con le condizioni migliori al momento, raggruppati per macro-zona (Nord Sardegna / Sud Sardegna), calcolata ordinando il punteggio pesato già esistente — nessuna nuova logica di calcolo.

---

## GATE FREEMIUM
Senza login: previsione fino a 3 giorni. Con login: previsione a 7 giorni + webcam + swell/corrente dettagliati + nuvole/pioggia. Temperatura acqua **sempre gratuita**, non gated.

## LIVELLO UTENTE
Autodichiarato dall'utente per ogni sport (surf: 2 livelli; kayak/SUP: 3 livelli), nessun test di valutazione — ci si fida della sua autovalutazione.

## SESSIONI (diario opzionale)
Nasce quando l'utente entra davvero in acqua (non all'apertura app). Sport noto dal contesto. Recensione facoltativa post-uscita chiede: spot/zona, orario effettivo, condizioni percepite, affollamento (poco/normale/affollato — stima crowdsourced).

---

## SPOT SURF (9, tutti Nord Sardegna)

| Spot | GPS | Bearing | Finestra swell | Bottom | Visibilità | Note |
|---|---|---|---|---|---|---|
| Platamona Beachbreak | 40.819341, 8.461822 | 020° | N-NE | Sabbia | Pubblico | Shorebreak, correnti risacca. **Schermatura Golfo Asinara** |
| Platamona Torretta | 40.820691, 8.454805 | 020° | N-NNW | Roccia | Pubblico | Scogli, shorebreak. **Schermatura Golfo Asinara** |
| Marritza | 40.871582, 8.628347 | ~020° | N-NE | Roccia | **Nascosto** | Molto pericoloso. Favorevole NE pieno |
| Lu Bagnu Right | 40.906257, 8.688134 | ~020° | NW | Sabbia/roccia | **Nascosto** | Rocce, correnti. Favorevole NE |
| Lu Bagnu Left | 40.906915, 8.688869 | ~020° | NW | Sabbia/roccia | Pubblico | Rocce sommerse. Favorevole NE, secondario NW |
| La Ciaccia | 40.918954, 8.777462 | ~020° | NW | Sabbia/roccia | Pubblico | Rocce, fondale basso. Ideale maestrale forte/NW |
| La Marinedda | 41.016269, 8.886206 | 222° | NW-W | Sabbia/roccia | Pubblico | Shorebreak, correnti, rocce |
| Porto Ferro | 40.685856, 8.205784 | 270° | SW-NW | Misto (sabbia prevalente) | Pubblico | Baia aperta, **NO schermatura**. Correnti, shorebreak, secche |
| Badesi | 40.995, 8.870 | 020° | N-NE | Sabbia | Pubblico | Correnti forti vicino foce Coghinas |

## ZONE KAYAK/SUP (4, cardinali)

| Zona | Area | Bearing | Favorevole | Sfavorevole (onshore) | Offshore |
|---|---|---|---|---|---|
| Nord | Porto Torres-Castelsardo-S.Teresa-La Maddalena | 000° | E-SE | N-NE | S-SW |
| Sud | Cagliari-Villasimius-Chia-Pula | 180° | E-NE/W-NW | S-SE | N-NW |
| Est | Orosei-Cala Gonone-Arbatax-Villasimius | 090° | N-S | E-SE | W-NW |
| Ovest | Alghero-Bosa-Oristano-Costa Verde-Sulcis occ. | 270° | N-S | W-SW | E-NE |

---

## MOTORE DI RISCHIO

### Pipeline: dati grezzi → variabili derivate
1. **Vento relativo**: angolo tra `wind_direction_10m` e coast bearing → 0-40°=onshore, 40-140°=cross-shore, 140-180°=offshore
2. **Schermatura Golfo Asinara** (SOLO Platamona Beachbreak+Torretta): `swell_effettivo = swell_wave_height × fattore(direzione)`. Fattori: 315-345°(maestrale NW)=0,2 · 345-000°=0,45 · 000-045°(NE)=0,75 · 045-090°(E)=0,95 · fuori range=1,0. Tutti gli altri 7 spot usano `swell_wave_height` grezzo
3. **Qualità onda**: rapporto `wind_wave_height / swell_wave_height`
4. **Finestra esposizione**: `swell_wave_direction` deve rientrare nel range dello spot, altrimenti non conta
5. **Moltiplicatore bottom**: su altezza onda percepita (sabbia vs roccia)
6. **Conversione corrente**: `ocean_current_velocity` arriva in km/h → nodi = km/h ÷ 1,852

### Soglie SURF — logica "doppia coda" (sicurezza + surfabilità)
ROSSO sia piatto/non surfabile sia pericoloso, non solo un estremo. Vento cross-shore buono da 7 nodi (pericoloso oltre 18). Onshore: verde<10 · giallo<18 · rosso>22. Offshore: verde<5 · giallo<10 · rosso≥10.

**Onda PRINCIPIANTE**: rosso piatto <0,40m · verde 0,40-0,80m · giallo 0,80-1m · rosso pericoloso >1m
**Onda PRATICANTE**: rosso piatto <0,50m · giallo 0,50-0,80m · verde 0,80-2m · giallo 2-2,5m · rosso pericoloso >2,5m

Rapporto wind_wave/swell: verde<0,4 · giallo 0,4-0,8 · rosso>0,8. Periodo: min 5s surfabile, <8s disorganizzato, 8-12s discreto, >12s groundswell tollerante.

### Soglie KAYAK/SUP (identiche per entrambi, 3 livelli, uguali su tutte le 4 zone)
**Vento (nodi)**: Principiante 0-5/5-8/>8 · Praticante 0-10/10-15/>15 · Esperto 0-15/15-20/>20
**Onda (m)**: Principiante 0-0,3/0,3-0,5/>0,5 · Praticante 0-0,5/0,5-1/>1 · Esperto 0-1/1-1,5/>1,5
**Corrente (nodi)**: Principiante 0-0,5/0,5-1/>1 · Praticante 0-1/1-2/>2 · Esperto 0-2/2-4/>4

### Aggregazione finale: punteggio pesato + soglia di veto
Verde=0, giallo=1, rosso=2. Somma pesata, MA se una variabile di veto è rossa → risultato finale rosso a prescindere dal punteggio.
**Pesi SURF**: Vento 35% · Onda 30% · Qualità onda 20% · Periodo 15% (veto: onda oltre soglia rossa)
**Pesi KAYAK/SUP**: Vento 40% · Corrente 35% · Onda 25% (veto: vento offshore forte, corrente rossa)

### Indicatore Energia onda (⚠️, si aggiunge al colore)
```
Energia (kJ) = 15 × altezza²(m) × periodo(s)
```
Costante 15 (validata confrontando con la scala reale usata dal settore, es. Surf-Forecast/Surfline). Soglia ⚠️ a 1000 kJ. Scala: 100kJ=appena surfabile, 200-1000=punchy, 1000-5000+=pesante/pericoloso. Calcolare SEMPRE sull'onda effettiva (post-schermatura per Platamona), mai sul dato grezzo.

### Indicatore "Condizione mare" (box separato, comunica pulizia non sicurezza)
```
Velocità onda (nodi) ≈ 3,03 × periodo(s)
Rapporto = vento attuale(nodi) ÷ velocità onda(nodi)
```
- **Vetroso**: vento < 3kt, qualsiasi rapporto
- **Organizzato**: rapporto < 0,4
- **Parzialmente organizzato**: rapporto 0,4-0,7
- **Mosso**: rapporto 0,7-1,0
- **Disordinato**: rapporto > 1,0

### Indicatore Affidabilità previsione
Basato su quante ore avanti guarda la previsione: 0-24h = Alta · 24-72h = Media · 72h+ = Bassa.

### Consiglio muta (da temperatura acqua)
```
≥ 26°C   → Lycra (nessuna muta)
23-25°C  → Muta 1,5mm (shorty)
20-22°C  → Muta 3/2mm
10-19°C  → Muta 4/3mm
```

### Frase riassuntiva automatica — template
Il colore del semaforo decide la struttura base, poi si aggiungono eventuali avvertimenti, poi il trend in coda:

| Condizione | Template |
|---|---|
| Verde + Vetroso | "Mare a specchio, vento quasi assente. Condizioni ideali." |
| Verde + Organizzato | "Onda {altezza}m pulita, vento {velocità}kt {direzione}. Buone condizioni." |
| Verde + Parz. organizzato | "Onda buona ma un po' mossa dal vento. Si surfa bene comunque." |
| Giallo + Organizzato (onda piccola) | "Onda piccola ma pulita. Va bene per allenarsi." |
| Giallo + Mosso/Disordinato | "Condizioni mediocri, il vento sta disturbando l'onda." |
| Rosso piatto | "Mare piatto, oggi non c'è abbastanza onda." |
| Rosso pericoloso + Disordinato | "Onda grande e mare disordinato. Solo esperti." |
| Rosso pericoloso + Organizzato | "Onda grande ma pulita. Potente, solo esperti." |
| + vento onshore forte (qualsiasi colore) | "...ma il vento onshore forte ne penalizza la qualità." |
| + trend (in coda, sempre) | "...In {crescita/calo} nelle prossime ore." |

*(Nota: template in fase di validazione con l'utente, possono essere affinati durante lo sviluppo)*

### Logica "finestra migliore del giorno" (surf e kayak)
Scansione ora per ora, trova blocchi di verde continuo con durata minima 2-2,5h. Giallo ammesso solo come margine/transizione ai bordi, mai come core. Margine di errore: buffer temporale sui bordi + tolleranza sulle soglie vicino al confine tra colori. Include trend e incrocio con alba/tramonto (scarta o segnala finestre fuori dalle ore di luce). Per il kayak, in più: "orario limite di rientro consigliato" quando il trend peggiora (avviso più marcato che nel surf, per il rischio di restare bloccati al largo — legato al ciclo di brezza termica sarda).

---

## SCHEMA DATI

```
sports              → surf, kayak, sup (livelli: 2 per surf, 3 per kayak/sup)
spots               → 9 spot surf, campi: visibility (pubblico/nascosto), webcam_url, webcam_fonte
kayak_zones         → 4 zone macro
thresholds          → soglie per sport+livello+variabile
risk_weights        → pesi + flag veto per sport+variabile
users               → Supabase Auth
user_sport_levels   → livello utente PER sport (autodichiarato)
sessions            → diario opzionale via recensione post-uscita
forecast_cache_marine / forecast_cache_wind → cache per CELLA DI GRIGLIA (non per spot singolo — spot vicini condividono cella), con campo per marcare dati mancanti/non disponibili
```

## AGGIORNAMENTO DATI (cron)
**Due volte al giorno, a mezzogiorno e mezzanotte**: chiama Open-Meteo solo per le celle di griglia uniche coperte, salva dati grezzi + rischio precalcolato per ogni spot/sport/livello. L'utente legge sempre dalla cache, mai da Open-Meteo direttamente. Countdown visibile in UI verso il prossimo aggiornamento.

## GESTIONE ERRORI E DATI MANCANTI (principio: mai un dato falso spacciato per vero)
- **Cron fallisce**: l'app mostra l'ultimo dato buono in cache + avviso "Dati non aggiornati da X ore"
- **Buco in ore specifiche**: quell'ora mostra "dato non disponibile", mai zero o un valore inventato (uno zero potrebbe sembrare "mare piatto e sicuro")
- **API giù a lungo**: banner in cima all'app con l'ultimo aggiornamento affidabile noto

## PRIVACY E COOKIE POLICY
Da generare con un servizio come iubenda (piano gratuito disponibile) invece di un testo copiato da internet — copre email (Supabase Auth), geolocalizzazione, dati sessioni/recensioni, cookie tecnici di sessione. Da completare prima del lancio pubblico, non blocca lo sviluppo.

---

## FUORI DALL'MVP (roadmap futura)
- Pagamenti (Stripe/Lemon Squeezy) e alert personalizzati a pagamento
- Wave Consistency (punteggio di costanza delle condizioni nel giorno) — scartata
- Wingfoil/Kitesurf — esclusi (fuori competenze istruttore)
- Disclaimer di responsabilità legale in acqua — da scrivere prima del lancio pubblico
- Embed diretto webcam (solo link esterno per ora)
- Notifiche push: funzionano su Android/Desktop anche a browser chiuso; su iPhone solo se l'app è aggiunta alla schermata Home (iOS 16.4+) — prevedere un prompt guida visibile solo su iPhone
- Toggle unità vento nodi/km-h (conversione ×1,852), preferenza salvabile per utente loggato

## DA FARE PER INIZIARE (account già pronti)
- Creare la cartella locale del progetto, mettere dentro questo brief
- Setup Next.js + collegamento GitHub/Vercel
- Schema Supabase (partire da qui, prima della UI)
- Implementare conversione unità corrente (km/h→nodi) nel motore
