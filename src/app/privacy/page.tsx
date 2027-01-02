import type { Metadata } from "next";
import Link from "next/link";
import { Callout, DataItem, LegalPage, LegalSection } from "@/components/legal/LegalPage";
import { LEGAL_CONTACT, TERMS_PATH, resolveLegalContact } from "@/lib/legal/controller";

/**
 * Informativa privacy e cookie (GDPR art. 13; 18/12/2026). Descrive ciò che il
 * codice fa davvero: se cambia un trattamento (tabella nuova, fornitore nuovo,
 * dato in più negli eventi Umami o in Sentry…) questa pagina va aggiornata
 * insieme, con la data in `LEGAL_UPDATED_AT`. Riferimenti nel codice:
 * - account e profilo: `useAuth.ts`, `useProfile.ts`, `api/avatar`, migrazioni 0011, 0013;
 * - diario e recensioni: tabella `sessions`, 0013–0014, 0024 (calibrazione);
 * - "sul posto": trigger di 0014 (coordinate azzerate prima del salvataggio);
 * - posizione sulla mappa: `useUserLocation.ts` (resta nel browser);
 * - preferiti e avvisi: 0029–0031, `scripts/forecast/notify.mts` (GitHub Actions);
 * - analytics: `src/lib/analytics/analytics.ts`; errori: `sentryOptions.ts`;
 * - memoria del browser: cookie di Supabase Auth, `localStorage` del tema, `public/sw.js`.
 */

export const metadata: Metadata = {
  title: "Privacy e cookie · SeaPulse",
  description: "Quali dati tratta SeaPulse, perché, per quanto tempo, con quali fornitori e quali sono i tuoi diritti.",
};

export default function PrivacyPage() {
  const contact = resolveLegalContact(LEGAL_CONTACT, process.env.NODE_ENV);
  const mail = (
    <a href={`mailto:${contact.email}`} className="text-accent underline">
      {contact.email}
    </a>
  );

  return (
    <LegalPage title="Privacy e cookie" intro="Quali dati trattiamo, perché, per quanto tempo e quali sono i tuoi diritti.">
      <Callout>
        <p>
          <strong className="text-ink">In breve.</strong> Per guardare mappa, semafori e previsioni non serve un account e
          non usiamo cookie di profilazione né pubblicità. Se ti registri salviamo solo ciò che serve alle funzioni che usi:
          profilo, preferiti, diario, recensioni e avvisi. La tua posizione GPS non viene mai salvata. Non vendiamo né
          cediamo i tuoi dati a nessuno.
        </p>
      </Callout>

      <LegalSection title="1. Chi è il titolare">
        <p>
          Il titolare del trattamento è {contact.name}, che sviluppa e gestisce SeaPulse come progetto personale. Per
          qualsiasi domanda sui tuoi dati o per esercitare i tuoi diritti scrivi a {mail}.
        </p>
      </LegalSection>

      <LegalSection title="2. Quali dati trattiamo e perché">
        <DataItem
          title="Visita del sito (tutti)"
          what="indirizzo IP, tipo di browser e dispositivo, pagine e file richiesti, data e ora."
          why="mostrare il sito, la mappa e le previsioni e proteggerli da abusi e attacchi. Questi dati arrivano ai fornitori che ospitano il sito e la mappa (sezione 4) come per qualsiasi sito web."
          basis="legittimo interesse a fornire un servizio funzionante e sicuro (art. 6.1.f GDPR)."
          retention="solo nei registri tecnici dei fornitori, per il breve periodo previsto da ciascuno."
        />
        <DataItem
          title="Statistiche di visita (tutti)"
          what={
            <>
              pagine viste e tre azioni: apertura di uno spot (con il nome dello spot), cambio del giorno guardato (quanti
              giorni avanti) e accesso (con il metodo: email, registrazione o Google). Paese e città approssimativi sono
              ricavati dall&apos;indirizzo IP, che non viene salvato. Nessun cookie, nessun dato dell&apos;account, nessuna
              posizione GPS.
            </>
          }
          why="capire quali funzioni e quali spot servono davvero, in forma aggregata."
          basis="legittimo interesse a migliorare il servizio con statistiche anonime (art. 6.1.f GDPR)."
          retention="fino a 6 mesi in Umami."
        />
        <DataItem
          title="Errori dell'app (tutti)"
          what="descrizione tecnica dell'errore: pagina (senza parametri), browser, sistema operativo, versione dell'app. Indirizzo IP, utente, cookie e contenuti delle richieste sono esclusi prima dell'invio."
          why="trovare e correggere i malfunzionamenti."
          basis="legittimo interesse al buon funzionamento del servizio (art. 6.1.f GDPR)."
          retention="per il periodo limitato previsto da Sentry, poi cancellati automaticamente."
        />
        <DataItem
          title="Account"
          what={
            <>
              indirizzo email e password (salvata da Supabase solo in forma cifrata: nessuno può leggerla). Se entri con
              Google: email, nome e foto del profilo Google. Date di registrazione e ultimo accesso.
            </>
          }
          why="crearti un account, farti accedere e inviarti le email di servizio (conferma della registrazione, recupero della password, cambio dell'indirizzo)."
          basis="esecuzione del servizio che chiedi registrandoti (art. 6.1.b GDPR)."
          retention="finché tieni l'account. Quando lo cancelli spariscono anche tutti i dati collegati delle voci seguenti."
        />
        <DataItem
          title="Profilo pubblico"
          what={
            <>
              nome visibile, foto e la scelta delle recensioni anonime. All&apos;inizio il nome è quello del tuo account
              Google oppure &quot;Surfista&quot; con un numero, e la foto è quella di Google se c&apos;è: puoi
              cambiarli o toglierli quando vuoi dalla finestra dell&apos;account. L&apos;email non è mai mostrata ad altri.
            </>
          }
          why="mostrare chi ha scritto una recensione."
          basis="esecuzione del servizio (art. 6.1.b GDPR)."
          retention="finché tieni l'account o finché non li cambi."
        />
        <DataItem
          title="Diario delle sessioni e recensioni"
          what={
            <>
              spot, giorno e ora della sessione, affollamento, condizioni percepite e il testo che scrivi, il badge
              &quot;sul posto&quot; (sì/no). Le recensioni sono pubbliche: con il tuo nome e la tua foto, oppure come
              &quot;anonimo&quot; se scegli così (in quel caso restano comunque collegate al tuo account, ma non sono mostrate
              ad altri con il tuo nome). Le recensioni &quot;sul posto&quot; possono essere confrontate con le previsioni, in
              forma aggregata, per migliorarne la precisione.
            </>
          }
          why="tenere il tuo diario, mostrare agli altri com'era il mare e tarare il calcolo dei semafori."
          basis="esecuzione del servizio (art. 6.1.b GDPR) e legittimo interesse a migliorare le previsioni (art. 6.1.f GDPR)."
          retention="finché tieni l'account o finché non le cancelli."
        />
        <DataItem
          title="Segnalazioni delle recensioni"
          what="chi segnala, quale recensione e il motivo scelto. Chi ha scritto la recensione non vede chi l'ha segnalata. Con 3 segnalazioni la recensione viene nascosta."
          why="tenere le recensioni utili e corrette."
          basis="legittimo interesse alla moderazione dei contenuti (art. 6.1.f GDPR)."
          retention="finché esiste la recensione o l'account di chi ha segnalato."
        />
        <DataItem
          title="Badge “sul posto” (posizione GPS)"
          what={
            <>
              quando inizi una sessione, e solo se il browser ti ha chiesto il permesso e lo hai dato, la tua posizione
              viene inviata una volta al nostro database, confrontata con quella dello spot (entro 2 km) e{" "}
              <strong className="text-ink">cancellata prima del salvataggio</strong>. Resta solo il risultato sì/no.
            </>
          }
          why="dare più peso alle recensioni di chi era davvero in spiaggia."
          basis="il tuo consenso, dato con il permesso di posizione del browser (art. 6.1.a GDPR): puoi negarlo o revocarlo nelle impostazioni del browser senza perdere altre funzioni."
          retention="le coordinate non vengono conservate."
        />
        <DataItem
          title="Centrare la mappa su di te e tempi di guida"
          what="se lo consenti, la mappa si centra sul tuo tratto di costa e “Spot migliori” stima quanto dista ogni spot in auto. Il conto si fa nel tuo dispositivo, con una tabella uguale per tutti."
          why="farti trovare subito gli spot vicini e dirti a che ora arriveresti."
          basis="il tuo consenso, dato con il permesso di posizione del browser (art. 6.1.a GDPR)."
          retention="la posizione resta nel tuo dispositivo: non viene inviata né salvata da noi."
        />
        <DataItem
          title="Spot preferiti e avvisi"
          what={
            <>
              gli spot che segni con la stella. Se accendi gli avvisi: l&apos;indirizzo di consegna e le chiavi tecniche
              fornite dal browser per le notifiche push, data dell&apos;ultimo invio, errori di consegna e l&apos;elenco
              degli avvisi già mandati (spot e fascia oraria), per non ripeterli.
            </>
          }
          why="mostrarti prima i tuoi spot e avvisarti quando le condizioni cambiano."
          basis="esecuzione del servizio per i preferiti (art. 6.1.b GDPR); il tuo consenso per gli avvisi (art. 6.1.a GDPR), che puoi revocare spegnendoli dall'account o dalle impostazioni del browser."
          retention="finché tieni la stella, gli avvisi accesi o l'account. Se un dispositivo smette di ricevere le notifiche, la sua iscrizione viene cancellata automaticamente."
        />
        <DataItem
          title="Email che ci scrivi"
          what="indirizzo e contenuto del messaggio."
          why="risponderti."
          basis="legittimo interesse a rispondere alle richieste (art. 6.1.f GDPR) o obbligo di legge, se eserciti i tuoi diritti (art. 6.1.c GDPR)."
          retention="il tempo necessario a gestire la richiesta."
        />
        <p>
          Non facciamo profilazione né pubblicità, non vendiamo dati e non prendiamo decisioni automatizzate che abbiano
          effetti giuridici su di te. I semafori sono un calcolo sulle condizioni del mare, non su di te.
        </p>
        <p>
          Il database viene copiato ogni notte in un backup cifrato, conservato per 30 giorni per poter ripristinare il
          servizio in caso di guasto: i dati cancellati spariscono anche dai backup entro questo periodo.
        </p>
      </LegalSection>

      <LegalSection title="3. Cookie e memoria del browser">
        <p>
          SeaPulse non usa cookie di profilazione, pubblicitari o di terze parti, e le statistiche funzionano senza cookie.
          Per questo non ti chiediamo il consenso con un banner. Usiamo solo strumenti tecnici, necessari a far funzionare
          ciò che chiedi:
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong className="text-ink">cookie di accesso</strong> (Supabase Auth): ti tengono collegato dopo il login e
            spariscono con il logout;
          </li>
          <li>
            <strong className="text-ink">memoria locale del browser</strong>: la scelta del tema chiaro o scuro, se la
            cambi a mano;
          </li>
          <li>
            <strong className="text-ink">service worker</strong>: un piccolo programma che il browser installa solo per
            ricevere e mostrare le notifiche, se le accendi.
          </li>
        </ul>
        <p>Puoi cancellare tutto dalle impostazioni del browser: perderai solo l&apos;accesso e le preferenze.</p>
      </LegalSection>

      <LegalSection title="4. A chi arrivano i dati">
        <p>
          Ci appoggiamo a fornitori che trattano i dati per nostro conto (responsabili del trattamento), solo per il
          servizio che svolgono:
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong className="text-ink">Supabase</strong>: database, account e foto del profilo; server a
            Londra (Regno Unito);
          </li>
          <li>
            <strong className="text-ink">Resend</strong>: spedisce le email di servizio (conferma della registrazione,
            recupero della password); riceve il tuo indirizzo e il testo dell&apos;email, e li conserva negli Stati Uniti;
          </li>
          <li>
            <strong className="text-ink">Vercel</strong>: ospita il sito; le funzioni del server girano a Londra;
          </li>
          <li>
            <strong className="text-ink">GitHub</strong>: esegue i programmi che aggiornano le previsioni, inviano gli
            avvisi e conservano il backup cifrato;
          </li>
          <li>
            <strong className="text-ink">Cloudflare</strong> e <strong className="text-ink">OpenFreeMap</strong>: servono
            le foto e le scritte della mappa al tuo browser; Cloudflare inoltra anche le email che ci scrivi alla nostra
            casella, che è su Gmail (Google);
          </li>
          <li>
            <strong className="text-ink">Umami</strong> (statistiche) e <strong className="text-ink">Sentry</strong>{" "}
            (errori), entrambi con dati conservati nell&apos;Unione Europea;
          </li>
          <li>
            <strong className="text-ink">Google</strong>, solo se scegli di entrare con Google, e le foto profilo di
            Google vengono caricate dai suoi server;
          </li>
          <li>
            i <strong className="text-ink">servizi di notifica</strong> del tuo browser (Apple, Google o Mozilla), che
            consegnano gli avvisi; il contenuto viene cifrato prima dell&apos;invio.
          </li>
        </ul>
        <p>
          Alcuni di questi fornitori sono società con sede negli Stati Uniti, e il Regno Unito è fuori dall&apos;Unione
          Europea. Questi trasferimenti avvengono con le garanzie previste dal GDPR: decisioni di adeguatezza della
          Commissione europea (Regno Unito, EU-US Data Privacy Framework) o clausole contrattuali standard.
        </p>
        <p>Le recensioni e il profilo pubblico sono visibili a chiunque usi SeaPulse, come descritto sopra.</p>
      </LegalSection>

      <LegalSection title="5. I tuoi diritti">
        <p>
          Puoi chiedere in ogni momento di accedere ai tuoi dati, correggerli, cancellarli, limitarne l&apos;uso, riceverli
          in un formato leggibile (portabilità) e opporti ai trattamenti basati sul legittimo interesse. Se hai dato un
          consenso (posizione, avvisi), puoi revocarlo quando vuoi: vale per il futuro.
        </p>
        <p>
          Puoi cancellare da solo l&apos;account, in qualsiasi momento, dalla finestra dell&apos;account (&quot;Elimina
          account&quot;): spariscono subito profilo, foto, diario, recensioni, segnalazioni, preferiti e avvisi. Per
          qualsiasi altra richiesta scrivi a {mail} dall&apos;indirizzo dell&apos;account: rispondiamo entro un mese. Puoi
          anche proporre reclamo al Garante per la
          protezione dei dati personali (
          <a href="https://www.garanteprivacy.it" target="_blank" rel="noopener" className="text-accent underline">
            garanteprivacy.it
          </a>
          ).
        </p>
      </LegalSection>

      <LegalSection title="6. Età minima">
        <p>
          Per creare un account devi avere almeno 14 anni. Sotto questa età serve il consenso di chi esercita la
          responsabilità genitoriale. La mappa e le previsioni si possono consultare senza account.
        </p>
      </LegalSection>

      <LegalSection title="7. Modifiche">
        <p>
          Se cambiamo il modo in cui trattiamo i dati aggiorniamo questa pagina e la data in alto; per i cambiamenti
          importanti lo segnaleremo anche nell&apos;app. Le regole d&apos;uso del servizio sono nelle{" "}
          <Link href={TERMS_PATH} className="text-accent underline">
            avvertenze e condizioni d&apos;uso
          </Link>
          .
        </p>
      </LegalSection>
    </LegalPage>
  );
}
