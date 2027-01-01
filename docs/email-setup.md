# Email di SeaPulse: configurazione

Ricezione con Cloudflare Email Routing, invio con Resend come SMTP di Supabase Auth. Tutto sui piani gratuiti.

- **Ricezione**: `privacy@seapulse.it` → inoltro a una casella personale.
- **Invio**: `SeaPulse <noreply@seapulse.it>`, solo email di accesso (conferma registrazione, recupero password).

Questo file è pubblico: niente chiavi, password o indirizzi personali. L'unico segreto è la chiave API di Resend e vive
solo nelle impostazioni SMTP di Supabase. Non serve nessuna variabile d'ambiente nuova, né su Vercel né su GitHub.

Valori controllati sulla documentazione ufficiale il 1 gennaio 2027 (fonti in fondo). Dove c'è scritto "copia il valore
mostrato", il valore è diverso per ogni account: non va preso da esempi o guide.

**Ordine da rispettare**: la pagina `/privacy` col nuovo contatto va online solo dopo la prova del passo 1, altrimenti le
richieste sui dati personali andrebbero perse.

## 1. Ricezione: Cloudflare Email Routing

1. Cloudflare → *Compute* → *Email Service* → **Email Routing** → *Onboard Domain* → `seapulse.it` → *Done*.
   - Cloudflare aggiunge da solo i record sulla radice: 3 MX, un TXT SPF e un TXT DKIM (`cf2024-1._domainkey`).
   - **Non attivare "Email Sending"**, che è un altro prodotto: aggiungerebbe un DMARC `p=reject`, troppo severo all'inizio.
2. *Destination Addresses* → aggiungi la casella personale → apri l'email di Cloudflare → *Verify email address*.
3. Dominio → *Routing Rules* → *Create routing rule*: `privacy` @ `seapulse.it`, azione *Send to an email*, destinazione la
   casella verificata → *Save*.
4. **Prova**: scrivi a `privacy@seapulse.it` da un indirizzo **diverso** dalla casella di destinazione (alcuni servizi
   scartano i messaggi che tornano allo stesso account). Deve arrivare; guarda anche nello spam.

L'inoltro serve solo a ricevere: rispondendo dalla casella personale, chi ha scritto vede l'indirizzo personale.

## 2. Invio: dominio su Resend

1. Resend → *Domains* → *Add domain* → `seapulse.it`, regione **Ireland (eu-west-1)**. La regione decide da dove partono le
   email; i dati dell'account restano comunque negli Stati Uniti (è scritto in `/privacy`).
2. Lascia **spenti** *Receiving* (la ricezione è di Cloudflare) e *open/click tracking* (riscrive i link e rompe quelli di
   Supabase).
3. Aggiungi i record: *Auto configure* (autorizza Resend a modificare il DNS), oppure *Manual setup* e a mano in
   Cloudflare → *DNS* → *Records*. Per `seapulse.it` Resend ha chiesto (1 gennaio 2027):

   | Tipo | Nome | Valore | Proxy |
   | --- | --- | --- | --- |
   | CNAME | `send` | copia il valore mostrato da Resend | DNS only |
   | CNAME | `rsend` | copia il valore mostrato da Resend | DNS only |
   | TXT | `resend._domainkey` | copia il valore mostrato da Resend (DKIM) | — |

   La documentazione di Resend mostra ancora un MX e un TXT su `send`: vale quello che mostra la dashboard.
4. *Verify DNS Records* finché lo stato è **Verified** (di solito minuti, al massimo 72 ore).
5. Il DPA (accordo sul trattamento dei dati) vale già dall'iscrizione: la copia firmata è in *Settings* → *Documents*.

### SPF: uno solo per nome

Ogni nome può avere **un solo** TXT che comincia con `v=spf1`; due sullo stesso nome rendono l'SPF non valido.
Qui non si toccano, perché stanno su nomi diversi:

- `seapulse.it` → SPF di Cloudflare (inoltro);
- `send.seapulse.it` e `rsend.seapulse.it` → SPF di Resend (invio), raggiunti tramite i CNAME.

Non aggiungere quindi l'SPF di Resend alla radice e non unire i due record.

## 3. DMARC iniziale

Cloudflare → *DNS* → *Records* → aggiungi, se `_dmarc` non esiste già:

| Tipo | Nome | Valore |
| --- | --- | --- |
| TXT | `_dmarc` | `v=DMARC1; p=none;` |

`p=none` osserva e non blocca niente. Un solo record `_dmarc`. Dopo qualche settimana di invii con `dmarc=pass` si passa a
`p=quarantine`. I rapporti (`rua=mailto:…`) sono facoltativi: aggiungili solo con un indirizzo che li riceve davvero.

## 4. SMTP in Supabase (progetto di produzione)

1. Resend → *API Keys* → *Create*: permesso **Sending access**, limitata a `seapulse.it`. Si vede una volta sola: incollala
   direttamente in Supabase, mai in file, chat o commit.
2. Supabase → *Authentication* → *Email* → **SMTP Settings** → attiva:

   | Campo | Valore |
   | --- | --- |
   | Sender email | `noreply@seapulse.it` |
   | Sender name | `SeaPulse` |
   | Host | `smtp.resend.com` |
   | Port | `465` |
   | Username | `resend` |
   | Password | la chiave API di Resend |

3. *Authentication* → *Providers* → *Email*: **Confirm email** acceso.

## 5. Site URL e redirect

Supabase → *Authentication* → **URL Configuration** (produzione):

- **Site URL**: `https://seapulse.it`, senza barra finale (i modelli aggiungono `/auth/confirm`).
- **Redirect URLs**: `https://seapulse.it/**`. Copre `/auth/callback` e `/auth/callback?next=/nuova-password`.
- Il vecchio `https://sea-pulse.vercel.app/**` si può togliere dopo le prove: quell'indirizzo rimanda già a `seapulse.it`.

Nel progetto di sviluppo restano `http://localhost:3000` e `http://localhost:3000/**`.

## 6. Modelli da incollare

Supabase → *Authentication* → *Email* → *Templates*. Da fare **dopo** l'SMTP: nei progetti Free creati dal 3 giugno 2026 i
modelli non si possono cambiare con l'invio predefinito. Copia ogni file da `<!DOCTYPE` in giù.

| Modello in Supabase | File | Oggetto |
| --- | --- | --- |
| Confirm sign up | `supabase/templates/conferma-registrazione.html` | Conferma la tua email per SeaPulse |
| Reset password | `supabase/templates/reimposta-password.html` | Scegli una nuova password per SeaPulse |
| Change email address | `supabase/templates/cambio-email.html` | Conferma il nuovo indirizzo per SeaPulse |

*Magic link* e *Invite user* non sono usati dall'app e restano predefiniti. Il cambio email non ha ancora una schermata
nell'app: il modello è pronto per quando ci sarà.

I link portano a `/auth/confirm` con `{{ .TokenHash }}`, quindi funzionano anche da un dispositivo diverso da quello della
registrazione. Variabili usate: `{{ .SiteURL }}`, `{{ .TokenHash }}`, `{{ .Email }}`, `{{ .NewEmail }}`
(controllate da `src/lib/legal/emailTemplates.test.ts`).

## 7. Limiti di invio

| Dove | Limite |
| --- | --- |
| Resend Free | 100 email al giorno (giorno UTC) e 3.000 al mese |
| Supabase con SMTP proprio | 30 email all'ora, modificabile in *Authentication* → *Rate Limits* |
| Supabase, stesso utente | 60 secondi tra due email |
| Supabase senza SMTP proprio | 2 all'ora, solo ai membri del team |

Oltre la quota Resend non mette in coda: l'email è persa e l'utente deve richiederla. Se arrivano registrazioni automatiche,
il primo rimedio è il CAPTCHA di Supabase Auth, che però richiede una modifica al codice.

## 8. Prove finali

Con un indirizzo che **non** è nel team Supabase, meglio due di fornitori diversi (per esempio Gmail e Outlook):

- [ ] Registrazione su `https://seapulse.it`: arriva in italiano da `SeaPulse <noreply@seapulse.it>`.
- [ ] È nella posta in arrivo, non nello spam.
- [ ] Il pulsante apre `https://seapulse.it/auth/confirm…` e si entra nell'app già collegati.
- [ ] Con una seconda registrazione, il link di riserva aperto da un altro dispositivo funziona.
- [ ] "Password dimenticata?" → email → `/nuova-password` → si entra con la password nuova.
- [ ] In Gmail → *Mostra originale*: `SPF`, `DKIM` e `DMARC` sono tutti `PASS`.
- [ ] Resend → *Emails*: gli invii risultano *Delivered*.
- [ ] `https://seapulse.it/privacy` mostra `privacy@seapulse.it` e una prova a quell'indirizzo arriva.
- [ ] L'account di prova si cancella da "Elimina account".

Controllo dei record da terminale:

```bash
dig +short MX seapulse.it
dig +short TXT seapulse.it              # un solo v=spf1
dig +short CNAME send.seapulse.it
dig +short CNAME rsend.seapulse.it
dig +short TXT resend._domainkey.seapulse.it
dig +short TXT _dmarc.seapulse.it
```

### Se qualcosa non va

- **Errore all'invio**: in Supabase → *Logs* → *Auth*. Di solito chiave sbagliata, dominio non *Verified* o mittente diverso
  da `@seapulse.it`.
- **Finisce nello spam**: controlla i tre `PASS`, segna "Non è spam" e riprova. Un dominio nuovo parte senza reputazione.
- **Link già usato al primo tocco**: alcuni filtri aziendali aprono i link prima dell'utente e li consumano. Per la
  registrazione basta provare ad accedere (l'account può essere già confermato); per la password va chiesto un altro link.

## Fonti

- Cloudflare: [Email Routing](https://developers.cloudflare.com/email-routing/get-started/enable-email-routing/),
  [record DNS](https://developers.cloudflare.com/email-routing/setup/email-routing-dns-records/)
- Resend: [Cloudflare](https://resend.com/docs/knowledge-base/cloudflare),
  [SMTP con Supabase](https://resend.com/docs/send-with-supabase-smtp),
  [DMARC](https://resend.com/docs/dashboard/domains/dmarc), [regioni](https://resend.com/docs/dashboard/domains/regions),
  [limiti](https://resend.com/docs/knowledge-base/account-quotas-and-limits)
- Supabase: [SMTP](https://supabase.com/docs/guides/auth/auth-smtp),
  [modelli](https://supabase.com/docs/guides/auth/auth-email-templates),
  [redirect](https://supabase.com/docs/guides/auth/redirect-urls), [limiti](https://supabase.com/docs/guides/auth/rate-limits)
