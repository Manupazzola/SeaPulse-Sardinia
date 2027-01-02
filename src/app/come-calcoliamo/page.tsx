import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { LogoMark } from "@/components/ui/Logo";
import { DATA_CREDITS, DATA_LICENSE_TEXT, MODEL_HORIZONS, SOURCES_PATH } from "@/lib/home/credits";
import { ASINARA_SHIELDING_BANDS, ASINARA_UNSHIELDED_FACTOR } from "@/lib/engine/shielding";
import { COVERAGE_POINTS, COVERAGE_STEP_DEG } from "@/lib/engine/swellCoverage";
import { BOTTOM_MULTIPLIERS } from "@/lib/engine/bottomMultiplier";
import { DEFAULT_WIND_SEA_EXPOSURE, windSeaOverrides } from "@/lib/engine/windSea";
import { CROSS_SHORE_MAX_ANGLE_DEG, ONSHORE_MAX_ANGLE_DEG } from "@/lib/engine/wind";
import { listSpotLevelCaps } from "@/lib/engine/spotLevelCap";
import { ENERGY_WARNING_THRESHOLD_KJ } from "@/lib/engine/energy";
import { GLASSY_WIND_THRESHOLD_KT } from "@/lib/engine/seaCondition";
import { INPUT_LIMITS, MAX_WAVE_RISE_PER_HOUR_M } from "@/lib/engine/inputValidity";
import { EDGE_BUFFER_MINUTES, MAX_YELLOW_MARGIN_HOURS, MIN_WINDOW_DURATION_MINUTES, THRESHOLD_TOLERANCE } from "@/lib/engine/bestWindow";
import { RELIABILITY_HIGH_HOURS, RELIABILITY_MEDIUM_HOURS } from "@/lib/engine/reliability";
import { THUNDER_LOOKAHEAD_HOURS } from "@/lib/engine/thunderstorm";
import { HEAVY_RAIN_MM_H, VERY_HEAVY_RAIN_MM_H } from "@/lib/engine/heavyRain";
import { STALE_AFTER_MS } from "@/lib/home/dataFreshness";
import { surfLevelLabel, type SurfLevel } from "@/lib/home/surfLevel";
import { t } from "@/lib/i18n/t";
import { fmt, percent, sectorText } from "@/lib/method/bandText";
import { SpotTable, ThresholdTables, WeightsTable } from "./LiveTables";

/**
 * "Come calcoliamo" (S4, 05/11/2026): fonti, modelli, schermature, soglie e limiti.
 * Nessun numero scritto a mano: le costanti arrivano dal motore (src/lib/engine/*),
 * soglie, pesi e spot dal DB (LiveTables.tsx). I testi restano in italiano nel
 * codice come il glossario (catalogo i18n: Fase 9).
 */

export const metadata: Metadata = {
  title: "Come calcoliamo · SeaPulse",
  description: "Da dove arrivano i dati di SeaPulse, come diventano un semaforo e cosa il calcolo non vede.",
};

const SECTIONS = [
  { id: "dati", title: "Da dove arrivano i dati" },
  { id: "spot", title: "Dal largo allo spot" },
  { id: "soglie", title: "Le soglie" },
  { id: "colore", title: "Dal punteggio al colore" },
  { id: "avvisi", title: "Avvisi che non cambiano il colore" },
  { id: "mancanti", title: "Dati mancanti o assurdi" },
  { id: "limiti", title: "Cosa il calcolo non vede" },
] as const;

const hours = (ms: number) => Math.round(ms / 3_600_000);

function slugName(slug: string): string {
  return slug
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export default function ComeCalcoliamoPage() {
  const caps = listSpotLevelCaps();
  const windSea = windSeaOverrides();

  return (
    <main className="min-h-dvh bg-surface text-ink">
      <div className="mx-auto max-w-2xl px-4 pt-[calc(env(safe-area-inset-top)+16px)] pb-[calc(env(safe-area-inset-bottom)+48px)]">
        <header className="mb-6 flex items-start justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2.5 text-2xl font-semibold tracking-[-0.01em]">
              <LogoMark height={22} />
              Come calcoliamo
            </h1>
            <p className="mt-1 text-sm text-ink-2">
              Da dove arrivano i dati, come diventano un semaforo e cosa il calcolo non vede.
            </p>
          </div>
          <Link href="/" className="shrink-0 pt-1 text-sm text-accent">
            Mappa
          </Link>
        </header>

        <div className="mb-6 rounded-xl border border-line bg-card p-4 text-sm leading-relaxed text-ink-2">
          <p>
            Per ogni spot e per ogni ora dei prossimi 7 giorni SeaPulse dà due semafori:{" "}
            <strong className="text-ink">{surfLevelLabel("principiante")}</strong> (soglie prudenti, per chi impara) e{" "}
            <strong className="text-ink">{surfLevelLabel("praticante")}</strong> (per chi ha esperienza). Stessi dati, soglie
            diverse. Il verde vuol dire <em>condizioni adatte</em>, non «sicuro»: il mare va sempre guardato con i propri occhi.
          </p>
          <p className="mt-2">
            Le soglie sono decise con un istruttore e i numeri di questa pagina sono quelli che il calcolo usa davvero,
            letti dallo stesso posto.
          </p>
        </div>

        <nav aria-label="Indice" className="mb-8">
          <ol className="grid gap-1 text-sm sm:grid-cols-2">
            {SECTIONS.map((s, i) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="text-accent">
                  {i + 1}. {s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <Section id="dati" n={1}>
          <P>
            Nessun dato è inventato da noi: usiamo previsioni ufficiali a dati aperti, scaricate e rielaborate due volte al
            giorno.
          </P>
          <dl className="my-3 grid gap-2 sm:grid-cols-2">
            <Fact term="Vento e meteo">
              {MODEL_HORIZONS.map((h) => `${h.model} per ${h.range}`).join(", ")}. Più vicino è il giorno, più fine è il
              modello: ICON-2I copre l’Italia a circa 2 km, ICON-EU l’Europa a circa 7 km, ECMWF il mondo.
            </Fact>
            <Fact term="Mare">
              Copernicus Marine (modello delle onde del Mediterraneo, circa 4 km): altezza e direzione dello swell, periodo, mare
              di vento, temperatura dell’acqua.
            </Fact>
          </dl>
          <P>
            Se un modello meteo non arriva, quelli rimasti coprono le ore che mancano e la scheda dello spot lo dice («Modello
            di riserva»). Se i dati non si aggiornano da più di {hours(STALE_AFTER_MS)} ore compare l’avviso «Dati non
            aggiornati». La scheda mostra sempre di quale bollettino si tratta.
          </P>
          <p className="mt-3 text-xs leading-snug text-ink-3">
            Fonti:{" "}
            {DATA_CREDITS.map((c, i) => (
              <span key={c.label}>
                {i > 0 && ", "}
                <a href={c.url} target="_blank" rel="noopener" className="underline">
                  {c.label}
                </a>
              </span>
            ))}
            . {DATA_LICENSE_TEXT}{" "}
            <Link href={SOURCES_PATH} className="underline">
              Elenco completo e licenze
            </Link>
          </p>
        </Section>

        <Section id="spot" n={2}>
          <P>
            I modelli danno il mare al largo, su una griglia. Allo spot arriva solo una parte di quell’onda: per questo, ora per
            ora, il calcolo applica quattro passaggi.
          </P>
          <Step title="1. La finestra dello spot">
            Ogni spot ha un settore di direzioni da cui lo swell riesce a entrare (la tabella in fondo a questa sezione). Uno
            swell che arriva da fuori quel settore non conta: per lo spot l’onda è zero.
          </Step>
          <Step title="2. La schermatura del Golfo dell’Asinara">
            Sugli spot dentro il golfo (indicati in tabella) l’isola dell’Asinara e la costa riparano dallo swell da nord-ovest e da nord.
            L’altezza si moltiplica per un fattore che dipende dalla direzione:
            <ul className="mt-2 space-y-1">
              {ASINARA_SHIELDING_BANDS.map((b) => (
                <li key={b.fromDeg} className="flex justify-between gap-3 rounded-lg border border-line bg-card px-3 py-1.5">
                  <span className="tabular-nums">{sectorText(b.fromDeg, b.toDeg)}</span>
                  <span className="font-semibold tabular-nums text-ink">×{fmt(b.factor)}</span>
                </li>
              ))}
              <li className="px-3 text-xs text-ink-3">Le altre direzioni: ×{fmt(ASINARA_UNSHIELDED_FACTOR)} (nessuna riduzione).</li>
            </ul>
            <span className="mt-2 block text-xs text-ink-3">
              Fattori provvisori, a gradini: li stiamo verificando in acqua spot per spot.
            </span>
            <span className="mt-2 block">
              Sugli spot con «copertura per direzione» in tabella, al posto di questi gradini usiamo {COVERAGE_POINTS} fattori
              calcolati dalla linea di costa, uno ogni {COVERAGE_STEP_DEG}° di direzione dello swell: dicono quanta parte
              dell’onda del largo supera punte e isole davanti allo spot (tra due direzioni si prende il valore intermedio).
            </span>
            <span className="mt-2 block text-xs text-ink-3">
              È una stima geometrica, senza i fondali: può sbagliare di 10–15 punti percentuali e la stiamo confrontando col
              mare vero.
            </span>
          </Step>
          <Step title="3. Il mare di vento">
            Oltre allo swell contiamo una parte del mare di vento del largo: il {percent(DEFAULT_WIND_SEA_EXPOSURE)}, sommato
            in energia allo swell e mai con vento da terra (la costa lo ripara). Il mare di vento peggiora anche la pulizia
            dell’onda, e quella resta calcolata sul solo swell. Da solo non basta per il verde: se lo swell allo spot è sotto
            la soglia minima surfabile, il semaforo arriva al massimo al giallo (onda corta e disordinata).
            {windSea.length > 0 && <> Quote diverse, tarate in acqua: {windSea.map(([slug, f]) => `${slugName(slug)} ${percent(f)}`).join(", ")}.</>}
            <span className="mt-2 block text-xs text-ink-3">
              Valore di partenza, uguale per tutti gli spot: lo stiamo tarando spot per spot con le osservazioni in acqua.
            </span>
          </Step>
          <Step title="4. Il fondale">
            Su roccia l’onda frange più ripida e pesa di più: per confrontarla con le soglie l’altezza si moltiplica per{" "}
            {Object.entries(BOTTOM_MULTIPLIERS)
              .map(([k, v]) => `×${fmt(v)} ${k}`)
              .join(", ")}
            .
          </Step>
          <Step title="Il vento rispetto alla costa">
            Lo stesso vento è buono o cattivo a seconda di come colpisce la riva. Confrontiamo la sua direzione con quella verso
            cui guarda lo spot: entro {ONSHORE_MAX_ANGLE_DEG}° è <strong>onshore</strong> (dal mare, rovina l’onda), da{" "}
            {ONSHORE_MAX_ANGLE_DEG}° a {CROSS_SHORE_MAX_ANGLE_DEG}° <strong>cross-shore</strong> (di lato), oltre{" "}
            {CROSS_SHORE_MAX_ANGLE_DEG}° <strong>offshore</strong> (da terra: pulisce l’onda ma, se forte, spinge al largo).
          </Step>
          <h3 className="mt-5 mb-2 text-sm font-semibold">Gli spot</h3>
          <SpotTable />
        </Section>

        <Section id="soglie" n={3}>
          <P>
            Ogni grandezza ha le sue fasce verde, giallo, rosso. L’onda ha due code rosse: troppo piccola (non c’è niente da
            surfare) e troppo grande (pericolosa). Questi sono i valori in uso adesso:
          </P>
          <ThresholdTables />
        </Section>

        <Section id="colore" n={4}>
          <P>
            Ogni grandezza vale 0 se verde, 1 se gialla, 2 se rossa. Si fa la media pesata, con questi pesi:
          </P>
          <WeightsTable />
          <P className="mt-3">
            Il risultato si arrotonda: sotto 0,5 è verde, da 0,5 a meno di 1,5 giallo, da 1,5 rosso. Poi vengono le regole che
            la media non può ammorbidire:
          </P>
          <ul className="mt-2 space-y-2 text-sm leading-relaxed text-ink-2">
            <Li>
              <strong className="text-ink">Veto</strong>: un’onda nella fascia pericolosa dà rosso, qualunque sia il resto.
            </Li>
            <Li>
              <strong className="text-ink">Niente da surfare</strong>: mare piatto o periodo nella fascia rossa danno rosso, senza
              veto. Nella scheda compare «mare piatto» o «periodo troppo corto», non un avviso di pericolo.
            </Li>
            {caps.map(({ slug, levelCode, cap }) => (
              <Li key={`${slug}-${levelCode}`}>
                <strong className="text-ink">
                  {slugName(slug)}, {(levelCode === "principiante" || levelCode === "praticante" ? surfLevelLabel(levelCode as SurfLevel) : levelCode)}
                </strong>
                : con vento da {sectorText(cap.windFromMinDeg, cap.windFromMaxDeg)} di almeno {fmt(cap.minWindKt)} kt il semaforo è{" "}
                {cap.color} ({t(cap.reason)}). È un pericolo noto di questo spot che il modello non misura.
              </Li>
            ))}
          </ul>
          <h3 className="mt-5 mb-2 text-sm font-semibold">Le finestre migliori</h3>
          <P>
            Blocchi di almeno {MIN_WINDOW_DURATION_MINUTES / 60} ore di verde nelle ore di luce, con al massimo{" "}
            {MAX_YELLOW_MARGIN_HOURS === 1 ? "un’ora gialla" : `${MAX_YELLOW_MARGIN_HOURS} ore gialle`} per lato e{" "}
            {EDGE_BUFFER_MINUTES} minuti tolti a ogni bordo. Per non spezzare una bella giornata per un decimale, un giallo entro
            il {percent(THRESHOLD_TOLERANCE)} da una fascia verde conta come verde; un rosso resta sempre rosso.
          </P>
        </Section>

        <Section id="avvisi" n={5}>
          <ul className="space-y-2 text-sm leading-relaxed text-ink-2">
            <Li>
              <strong className="text-ink">Temporali</strong>: avviso se previsto all’ora scelta o nelle {THUNDER_LOOKAHEAD_HOURS}{" "}
              ore dopo. Non cambia il semaforo: un fulmine non dipende dall’onda, la decisione resta tua.
            </Li>
            <Li>
              <strong className="text-ink">Pioggia forte</strong>: avviso da {fmt(HEAVY_RAIN_MM_H)} mm/h, intensa da{" "}
              {fmt(VERY_HEAVY_RAIN_MM_H)} mm/h.
            </Li>
            <Li>
              <strong className="text-ink">Energia</strong>: quanta forza porta l’onda (altezza al quadrato per il periodo). Da{" "}
              {fmt(ENERGY_WARNING_THRESHOLD_KJ)} kJ la scheda scrive «mare pesante».
            </Li>
            <Li>
              <strong className="text-ink">Condizione del mare</strong>: confronta il vento con la velocità dell’onda (vetroso
              sotto {fmt(GLASSY_WIND_THRESHOLD_KT)} kt). Descrive la qualità, non la sicurezza.
            </Li>
            <Li>
              <strong className="text-ink">Affidabilità</strong>: alta entro {RELIABILITY_HIGH_HOURS} ore, media fino a{" "}
              {RELIABILITY_MEDIUM_HOURS / 24} giorni, bassa oltre. Quando i modelli meteo non sono d’accordo sul vento, la scheda
              scrive «Previsione incerta» e l’affidabilità non è mai alta, anche a poche ore.
            </Li>
          </ul>
        </Section>

        <Section id="mancanti" n={6}>
          <P>
            Un dato che manca non diventa mai un colore: l’ora resta «—». Lo stesso vale per i valori che nessun mare reale
            produce, segno di un errore del modello: vento oltre {fmt(INPUT_LIMITS.windKt[1])} kt, onda oltre{" "}
            {fmt(INPUT_LIMITS.waveHeightM[1])} m, periodo oltre {fmt(INPUT_LIMITS.periodS[1])} s, o un’onda che sale di più di{" "}
            {fmt(MAX_WAVE_RISE_PER_HOUR_M)} m in un’ora.
          </P>
        </Section>

        <Section id="limiti" n={7}>
          <ul className="space-y-2 text-sm leading-relaxed text-ink-2">
            <Li>
              <strong className="text-ink">È una previsione, non una misura.</strong> Il modello può sbagliare l’ora d’arrivo di
              una mareggiata o la rotazione del vento.
            </Li>
            <Li>
              <strong className="text-ink">Correnti, risacca, secche, scogli</strong> non entrano nel calcolo, salvo le regole
              dello spot scritte sopra. Leggi le note dello spot e chiedi a chi c’è.
            </Li>
            <Li>
              <strong className="text-ink">Raffiche</strong>: usiamo il vento medio; le raffiche possono essere molto più forti.
            </Li>
            <Li>
              <strong className="text-ink">La griglia</strong>: lo spot prende i valori della cella più vicina; baie riparate,
              promontori e moli possono cambiare molto le cose in poche centinaia di metri.
            </Li>
            <Li>
              <strong className="text-ink">Il periodo</strong> è quello medio dello swell secondo il modello: in acqua, contato
              tra le onde di un set, può essere diverso.
            </Li>
            <Li>
              <strong className="text-ink">In verifica</strong>: i fattori di schermatura, il mare di vento e alcune finestre
              degli spot sono provvisori. Li confrontiamo con le uscite dell’istruttore e con stazioni e boe vere.
            </Li>
            <Li>
              <strong className="text-ink">Tu</strong>: forma fisica, attrezzatura, folla, ordinanze e bandiere sul posto contano
              più di qualsiasi semaforo. Nel dubbio, non entrare.
            </Li>
          </ul>
        </Section>

        <p className="mt-10 text-center text-sm">
          <Link href="/" className="text-accent">
            Torna alla mappa
          </Link>
        </p>
      </div>
    </main>
  );
}

function Section({ id, n, children }: { id: (typeof SECTIONS)[number]["id"]; n: number; children: ReactNode }) {
  const title = SECTIONS.find((s) => s.id === id)?.title;
  return (
    <section id={id} className="mb-10 scroll-mt-4">
      <h2 className="mb-3 text-lg font-semibold">
        <span className="text-ink-3">{n}.</span> {title}
      </h2>
      {children}
    </section>
  );
}

function P({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`text-sm leading-relaxed text-ink-2 ${className}`}>{children}</p>;
}

function Li({ children }: { children: ReactNode }) {
  return <li className="rounded-xl border border-line bg-card px-3 py-2">{children}</li>;
}

function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-card p-3">
      <dt className="text-xs font-semibold uppercase tracking-[0.1em] text-ink-3">{term}</dt>
      <dd className="mt-1 text-sm leading-relaxed text-ink-2">{children}</dd>
    </div>
  );
}

function Step({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mt-3">
      <h3 className="mb-1 text-sm font-semibold">{title}</h3>
      <div className="text-sm leading-relaxed text-ink-2">{children}</div>
    </div>
  );
}
