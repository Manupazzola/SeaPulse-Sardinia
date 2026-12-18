import type { Metadata } from "next";
import Link from "next/link";
import { Callout, LegalPage, LegalSection } from "@/components/legal/LegalPage";
import { LEGAL_CONTACT, PRIVACY_PATH, resolveLegalContact } from "@/lib/legal/controller";

/**
 * Avvertenze di sicurezza, limiti di responsabilità e regole d'uso (18/12/2026).
 * Il senso: i semafori sono stime automatiche da modelli, non una garanzia; chi
 * entra in acqua decide lui. I limiti di responsabilità valgono "nei limiti di
 * legge": per il codice civile (art. 1229) dolo e colpa grave non si escludono,
 * e per i consumatori restano le tutele del Codice del consumo.
 * Testi di sicurezza da far rileggere all'autore (istruttore) come gli altri.
 */

export const metadata: Metadata = {
  title: "Avvertenze e condizioni d'uso · SeaPulse",
  description: "Cosa sono e cosa non sono i semafori di SeaPulse, chi decide se entrare in acqua e le regole per usare il servizio.",
};

export default function AvvertenzePage() {
  const contact = resolveLegalContact(LEGAL_CONTACT, process.env.NODE_ENV);

  return (
    <LegalPage
      title="Avvertenze e condizioni d'uso"
      intro="Cosa sono i semafori di SeaPulse, cosa non sono, e le regole per usare il servizio."
    >
      <Callout>
        <p>
          <strong className="text-ink">I semafori sono stime automatiche, non una garanzia di sicurezza.</strong> Il mare
          può essere diverso da come lo prevede il modello e cambiare in poco tempo. Prima di entrare in acqua guarda
          sempre il mare con i tuoi occhi, rispetta bandiere, divieti e ordinanze e valuta le tue capacità. La decisione è
          solo tua.
        </p>
        <p className="mt-2">
          In caso di emergenza in mare chiama il <strong className="text-ink">1530</strong> (Guardia Costiera) o il{" "}
          <strong className="text-ink">112</strong>.
        </p>
      </Callout>

      <LegalSection title="1. Cos'è SeaPulse">
        <p>
          SeaPulse è un servizio gratuito che calcola, per gli spot della Sardegna, una stima delle condizioni del mare
          per il surf (e in prospettiva per kayak e SUP), a partire da previsioni meteo-marine pubbliche (elenco nella
          pagina{" "}
          <Link href="/fonti" className="text-accent underline">
            Fonti e licenze
          </Link>
          ). Il metodo è spiegato in{" "}
          <Link href="/come-calcoliamo" className="text-accent underline">
            Come calcoliamo
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection title="2. Cosa i semafori non sono">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong className="text-ink">Non sono osservazioni</strong>: nascono da modelli di previsione, che possono
            sbagliare altezza, periodo, direzione delle onde e forza del vento, soprattutto vicino alla costa e nei
            giorni più lontani.
          </li>
          <li>
            <strong className="text-ink">Non vedono tutto</strong>: correnti, risacca, scogli, fondali che cambiano,
            affollamento, temperatura dell&apos;acqua, inquinamento e qualità delle acque di balneazione non sono
            calcolati o lo sono solo in parte.
          </li>
          <li>
            <strong className="text-ink">Possono essere vecchi o mancare</strong>: se un aggiornamento non arriva, la
            scheda lo segnala; un dato mancante è mostrato come &quot;—&quot;, mai inventato.
          </li>
          <li>
            <strong className="text-ink">Non sostituiscono</strong> i bollettini e gli avvisi ufficiali (Protezione
            Civile, Aeronautica Militare), le ordinanze della Capitaneria di Porto e dei Comuni, le indicazioni dei
            bagnini, di una scuola o di un istruttore.
          </li>
          <li>
            <strong className="text-ink">Beginner e Surfer sono indicazioni generali</strong>, non una valutazione del
            tuo livello: solo tu sai cosa sei in grado di affrontare.
          </li>
          <li>
            L&apos;avviso di temporale è solo un&apos;informazione in più: la sua assenza non significa che non ci saranno
            temporali.
          </li>
        </ul>
        <p>
          Le informazioni sugli spot (accesso, fondale, orientamento, pericoli) sono indicative. Rispetta le proprietà
          private, le aree marine protette e i divieti di accesso o di balneazione.
        </p>
      </LegalSection>

      <LegalSection title="3. Responsabilità">
        <p>
          SeaPulse è offerto gratuitamente, &quot;così com&apos;è&quot;: facciamo del nostro meglio perché i calcoli siano
          corretti e il servizio disponibile, ma non possiamo garantire che le stime siano esatte, complete o aggiornate,
          né che il servizio funzioni sempre senza interruzioni.
        </p>
        <p>
          Usare SeaPulse non trasferisce a noi la decisione di entrare in acqua né la responsabilità delle sue
          conseguenze. Nei limiti consentiti dalla legge, non rispondiamo di danni a persone o cose derivanti
          dall&apos;affidamento sulle stime, da errori dei dati delle fonti o da interruzioni del servizio. Restano salvi i
          casi di dolo o colpa grave e i diritti che la legge riconosce ai consumatori e che non possono essere esclusi.
        </p>
      </LegalSection>

      <LegalSection title="4. Account e recensioni">
        <p>
          Per creare un account devi avere almeno 14 anni (sotto, con il consenso di un genitore) e indicare un indirizzo
          email che ti appartiene. Sei responsabile di ciò che fai con il tuo account e di custodire la password.
        </p>
        <p>Le recensioni sono pubbliche e servono a tutti: scrivi solo ciò che hai visto. Non sono ammessi:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>contenuti falsi, offensivi, discriminatori o minacciosi;</li>
          <li>dati personali di altre persone (nomi, foto, targhe, numeri di telefono);</li>
          <li>pubblicità, spam o link promozionali;</li>
          <li>contenuti che violano diritti d&apos;autore o altre leggi.</li>
        </ul>
        <p>
          Chiunque può segnalare una recensione; con 3 segnalazioni viene nascosta. Possiamo rimuovere contenuti che
          violano queste regole e, nei casi gravi o ripetuti, sospendere o chiudere l&apos;account. Pubblicando una
          recensione ci permetti, gratuitamente e senza esclusiva, di mostrarla in SeaPulse finché non la cancelli o
          chiudi l&apos;account.
        </p>
      </LegalSection>

      <LegalSection title="5. Notifiche">
        <p>
          Gli avvisi sugli spot preferiti sono una comodità: possono arrivare in ritardo, non arrivare (telefono spento,
          browser chiuso, impostazioni del sistema) o basarsi su previsioni poi cambiate. Non contare sugli avvisi per la
          tua sicurezza: controlla sempre la scheda dello spot e il mare.
        </p>
      </LegalSection>

      <LegalSection title="6. Dati personali">
        <p>
          Come trattiamo i tuoi dati è spiegato nella pagina{" "}
          <Link href={PRIVACY_PATH} className="text-accent underline">
            Privacy e cookie
          </Link>
          .
        </p>
      </LegalSection>

      <LegalSection title="7. Modifiche, legge e contatti">
        <p>
          Possiamo cambiare, sospendere o chiudere il servizio, o aggiornare queste condizioni: la data in alto indica
          l&apos;ultima versione. Si applica la legge italiana; per i consumatori resta competente il giudice del luogo di
          residenza.
        </p>
        <p>
          SeaPulse è un progetto di {contact.name}. Per segnalazioni, errori nei dati degli spot o qualsiasi domanda scrivi a{" "}
          <a href={`mailto:${contact.email}`} className="text-accent underline">
            {contact.email}
          </a>
          .
        </p>
      </LegalSection>
    </LegalPage>
  );
}
