"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { SpotDetailState } from "@/lib/home/useSpotDetail";
import { useHourlySpotDetail } from "@/lib/home/useHourlySpotDetail";
import { useWindNow } from "@/lib/home/useWindNow";
import { THUMB_FALLBACK_ZOOM, thumbTiles } from "@/lib/home/photoTiles";
import { useBestWindow } from "@/lib/home/useBestWindow";
import type { SessionState } from "@/lib/home/useSession";
import { SURF_LEVEL_LABEL, SURF_LEVELS } from "@/lib/home/surfLevel";
import { isFeatureUnlocked } from "@/lib/home/featureGates";
import { isHeavyEnergy } from "@/lib/engine/energy";
import type { RiskColor, SeaCondition } from "@/lib/supabase/enums";
import type { ForecastReliability } from "@/lib/engine/reliability";
import { forecastConfidence } from "@/lib/engine/forecastConfidence";
import { HourlyDetailView } from "./HourlyDetailView";
import { WindCompassView } from "./WindCompassView";
import { CompassArrow } from "./CompassArrow";
import { BestWindowCard } from "./BestWindowCard";
import { daySunLabels } from "@/lib/home/daylightLabel";
import { SheetShell, SheetNavRow, Metric } from "./SheetUi";
import { HourStepper } from "./HourStepper";
import { RainAlertCard } from "./RainAlertCard";
import { ThunderAlertCard } from "./ThunderAlertCard";
import { WithInfo } from "./InfoTip";
import { DATA_CREDITS, DATA_LICENSE_TEXT, MODEL_HORIZONS_TEXT } from "@/lib/home/credits";
import { ReviewsView, SpotReviewsPreview } from "./SpotReviews";
import { useSpotReviews } from "@/lib/home/useSpotReviews";
import { useModelStatus } from "@/lib/home/useModelStatus";
import { t, type MessageKey } from "@/lib/i18n/t";

export type SheetView = "main" | "hourly" | "satellite" | "reviews";

/**
 * Se il browser supporta la View Transitions API (Chromium, Safari recenti),
 * il cambio di `view` viene animato — in particolare il badge bussola e il
 * contenitore foto della vista satellitare condividono un
 * view-transition-name (.vt-wind-photo in globals.css), quindi il browser fa
 * "crescere" la miniatura fino a diventare la foto grande da solo. Altrimenti
 * l'aggiornamento dello stato resta semplicemente istantaneo — mai un errore.
 */
function withViewTransition(update: () => void) {
  // Pagina non visibile (app in background, tab nascosta): il browser
  // annullerebbe comunque l'animazione, meglio non avviarla.
  if (typeof document !== "undefined" && typeof document.startViewTransition === "function" && !document.hidden) {
    const transition = document.startViewTransition(update);
    // L'update sopra è già eseguito in modo sincrono (lo stato React cambia
    // comunque): se poi l'animazione viene scartata dal browser — tipico
    // "Document hidden" se la tab perde il focus a metà — non è un errore
    // funzionale, ma TUTTE e tre le sue promise si rifiutano: intercettarne
    // una sola lasciava "Transition was aborted" non gestito.
    transition.ready.catch(() => {});
    transition.updateCallbackDone.catch(() => {});
    transition.finished.catch(() => {});
  } else {
    update();
  }
}

/** Status palette: il colore non è mai solo — porta sempre simbolo + etichetta
 *  + significato ("condizioni adatte", mai "sicuro": decisione dell'autore, 31/10/2026). */
const SEMAFORO: Record<RiskColor, { color: string; symbol: string; label: MessageKey; meaning: MessageKey }> = {
  verde: { color: "var(--color-risk-green)", symbol: "✓", label: "risk.verde", meaning: "risk.verde.meaning" },
  giallo: { color: "var(--color-risk-amber)", symbol: "!", label: "risk.giallo", meaning: "risk.giallo.meaning" },
  rosso: { color: "var(--color-risk-red)", symbol: "✕", label: "risk.rosso", meaning: "risk.rosso.meaning" },
};

const SEA_CONDITION_LABEL: Record<SeaCondition, string> = {
  vetroso: "Glassy",
  organizzato: "Organizzato",
  parzialmente_organizzato: "Parz. organizzato",
  mosso: "Mosso",
  disordinato: "Disordinato",
};

const RELIABILITY_DOTS: Record<ForecastReliability, number> = { alta: 3, media: 2, bassa: 1 };

const WETSUIT_LABEL: Record<string, string> = {
  lycra: "Lycra",
  shorty_1_5mm: "Muta 1,5mm",
  wetsuit_3_2mm: "Muta 3/2mm",
  wetsuit_4_3mm: "Muta 4/3mm",
  wetsuit_5_4mm_booties: "Muta 5/4mm + calzari",
};

type Props = {
  spotId: number;
  spotName: string;
  detail: SpotDetailState;
  /** Ora selezionata sullo slider HOME — alimenta anche la bussola vento, che ora segue lo slider. */
  hourOffset: number;
  /** Determina il gate freemium (vedi featureGates.ts) — nuvole/pioggia oggi
   *  sono gratis per tutti, ma il controllo c'è già pronto per quando non lo sarà più. */
  loggedIn: boolean;
  onClose: () => void;
  /** "sheet" (default, mobile) = bottom sheet flottante; "panel" (desktop) = riempie l'aside. */
  variant?: "sheet" | "panel";
  /** Diario sessioni (solo se loggato — vedi useSession.ts). undefined = utente non loggato, niente bottone. */
  session?: SessionState;
  /** Avvisato a ogni cambio di vista (e "main" alla chiusura): nel dettaglio
   *  orario la pagina nasconde lo slider, lì non serve. */
  onViewChange?: (view: SheetView) => void;
  /** − / + dell'ora dentro la vista vento (solo telefono, vedi WindCompassView). */
  onHourStep: (delta: number) => void;
};

export function SpotSheet({
  spotId,
  spotName,
  detail,
  hourOffset,
  loggedIn,
  onClose,
  variant = "sheet",
  session,
  onViewChange,
  onHourStep,
}: Props) {
  const [view, setView] = useState<SheetView>("main");
  // punto (lat,lng) la cui tessera di dettaglio (zoom 16) manca: si ripiega sullo zoom 15
  const [thumbFallbackFor, setThumbFallbackFor] = useState("");

  useEffect(() => {
    onViewChange?.(view);
    return () => onViewChange?.("main");
  }, [view, onViewChange]);
  const hourlyDetail = useHourlySpotDetail(view === "hourly" ? spotId : null);
  // sempre attivo (non solo per la vista satellitare): alimenta anche il badge
  // bussola compatto sempre visibile nella scheda principale. Segue hourOffset
  // come il resto della scheda (non più fissa su "adesso").
  const windNow = useWindNow(spotId, hourOffset);
  const thumbKey = windNow.data ? `${windNow.data.lat},${windNow.data.lng}` : "";
  const thumbFallback = thumbKey !== "" && thumbFallbackFor === thumbKey;
  // a zoom 15 una tessera copre il doppio: 200 px mantengono la stessa inquadratura della miniatura
  const thumbTilePx = thumbFallback ? 200 : 100;
  const bestWindow = useBestWindow(spotId);
  // alba e tramonto del giorno guardato sullo slider (calcolati, ora italiana)
  const daySun = windNow.data ? daySunLabels(windNow.data.lat, windNow.data.lng, hourOffset) : null;
  const modelStatus = useModelStatus();
  // anteprima: le 2 più recenti; la vista completa carica a pagine solo quando aperta
  const reviewsPreview = useSpotReviews(spotId, 2);
  const reviewsAll = useSpotReviews(view === "reviews" ? spotId : null, 20);

  const { data, loading, error } = detail;

  if (view === "reviews") {
    return (
      <ReviewsView
        spotName={spotName}
        state={reviewsAll}
        onBack={() => setView("main")}
        variant={variant}
        loggedIn={loggedIn}
      />
    );
  }
  if (view === "hourly") {
    return (
      <HourlyDetailView spotName={spotName} detail={hourlyDetail} onBack={() => setView("main")} variant={variant} />
    );
  }
  if (view === "satellite") {
    return (
      <WindCompassView
        spotName={spotName}
        wind={windNow}
        onBack={() => withViewTransition(() => setView("main"))}
        variant={variant}
        hourOffset={hourOffset}
        onHourStep={onHourStep}
      />
    );
  }

  return (
    <SheetShell variant={variant}>
      <header className="flex items-start justify-between gap-3 px-4 pt-4">
        <div className="min-w-0">
          <h2 className="truncate text-[19px] font-semibold leading-tight tracking-[-0.01em] text-ink">{spotName}</h2>
          <p className="mt-0.5 text-[11px] uppercase tracking-[0.14em] text-ink-3">Spot surf</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Chiudi scheda spot"
          className="-mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-card-2 hover:text-ink"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
            <path d="m4 4 8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
          </svg>
        </button>
      </header>

      {/* Telefono: l'ora si cambia qui, sopra i semafori a cui si riferisce,
          invece che con la pillola fluttuante che copriva la scheda. */}
      {variant === "sheet" && (
        <HourStepper
          hourOffset={hourOffset}
          onStep={onHourStep}
          className="mx-4 mt-3 rounded-xl border border-line bg-card/70 px-1.5 py-1.5"
        />
      )}

      {/* con dati già a schermo (stesso spot, altra ora) niente "Carico…": restano finché arrivano i nuovi */}
      {loading && !data && <p className="px-4 py-6 text-sm text-ink-3">Carico i dati…</p>}
      {error && <p className="px-4 py-6 text-sm text-risk-red">Dati non disponibili: {error}</p>}

      {!error && data?.isMissing && (
        <p className="mx-4 my-4 rounded-xl border border-risk-amber/35 bg-risk-amber/10 px-4 py-3 text-sm text-ink-2">
          Dato non disponibile per quest&apos;ora.
        </p>
      )}

      {!error && data && !data.isMissing && (
        <div className="flex flex-col gap-3 px-4 pt-3.5 pb-4">
          {/* Verdetto: due riquadri distinti invece di uno con la bussola a
              fianco — provato su richiesta dell'utente. Sinistra semaforo +
              frase, destra la bussola con la foto satellitare, più grande
              di prima (96px, non più 56) ora che ha una foto vera dietro. */}
          <div className="grid grid-cols-[1fr_auto] items-stretch gap-3">
            <section className="relative min-w-0 rounded-xl border border-line bg-card/70 p-2.5">
              <WithInfo term="livelli">
                {(infoButton) => (
                  <>
                    <span className="absolute right-2.5 top-2.5">{infoButton}</span>
                    {/* Un semaforo per livello, stessi dati: il giudizio cambia
                        solo per le soglie. La frase sotto è oggettiva, uguale per tutti. */}
                    <ul className="flex flex-col gap-1.5 pr-5">
                      {SURF_LEVELS.map((level) => {
                        const verdict = data.verdicts[level];
                        return (
                          <li key={level} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="w-[62px] shrink-0 text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-3">
                              {SURF_LEVEL_LABEL[level]}
                            </span>
                            {verdict ? (
                              <>
                                <span
                                  aria-hidden
                                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-on-risk"
                                  style={{ backgroundColor: SEMAFORO[verdict.color].color }}
                                >
                                  {SEMAFORO[verdict.color].symbol}
                                </span>
                                <span className="text-[13px] font-semibold uppercase tracking-[0.08em] text-ink">
                                  {t(SEMAFORO[verdict.color].label)}
                                </span>
                                <span className="text-[12px] text-ink-2">{t(SEMAFORO[verdict.color].meaning)}</span>
                                {verdict.vetoTriggered && (
                                  <span className="rounded-md bg-risk-red/15 px-1.5 py-0.5 text-[11px] font-medium text-risk-red">
                                    {t("risk.veto")}
                                  </span>
                                )}
                                {verdict.nothingToSurf && (
                                  <span className="rounded-md bg-card-2 px-1.5 py-0.5 text-[11px] font-medium text-ink-2">
                                    {t(`risk.nothing.${verdict.nothingToSurf}`)}
                                  </span>
                                )}
                                {verdict.capReason && (
                                  <span className="rounded-md bg-risk-red/15 px-1.5 py-0.5 text-[11px] font-medium text-risk-red">
                                    {t(verdict.capReason)}
                                  </span>
                                )}
                              </>
                            ) : (
                              <span className="text-[12px] text-ink-3">—</span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                    {/* Rosso che può essere pericoloso (per uno qualsiasi dei
                        livelli): una riga sola di attenzione, richiesta
                        dell'autore 31/10/2026. Non col mare piatto o il periodo
                        corto: lì non c'è niente da surfare, non un pericolo. */}
                    {SURF_LEVELS.some((level) => {
                      const v = data.verdicts[level];
                      return v?.color === "rosso" && (v.nothingToSurf === null || v.capReason !== null);
                    }) && (
                      <p className="mt-2 text-[12px] font-medium leading-snug text-risk-red">
                        {t("risk.rosso.caution")}
                      </p>
                    )}
                    {data.summaryPhrase && (
                      <p className="mt-2 border-t border-line pt-2 text-[13px] leading-snug text-ink-2">
                        {data.summaryPhrase}
                      </p>
                    )}
                  </>
                )}
              </WithInfo>
            </section>

            {windNow.data && !windNow.data.isMissing && windNow.data.windDirectionDeg !== null && (
              <section className="flex items-center justify-center rounded-xl border border-line bg-card/70 p-2.5">
                {/* Cliccabile: apre la vista satellitare a schermo intero —
                    non più dietro un bottone/nav-row separato, è la mini
                    mappa stessa il punto d'ingresso (richiesta esplicita
                    dell'utente). vt-wind-photo qui e nel contenitore foto di
                    WindCompassView condividono il view-transition-name: il
                    browser anima la miniatura che "cresce" fino a diventare
                    la foto grande, non un semplice switch istantaneo. */}
                <button
                  type="button"
                  onClick={() => withViewTransition(() => setView("satellite"))}
                  aria-label="Apri la vista satellitare del vento"
                  title="Vento — apri la vista satellitare"
                  className="relative h-24 w-24 shrink-0 overflow-hidden rounded-full vt-wind-photo"
                >
                  {/* miniatura dalle tessere dell'ortofoto della costa: 96 px ≈ 440 m */}
                  <div aria-hidden className="absolute inset-0 bg-[#10262f]">
                    {thumbTiles(
                      windNow.data.lat,
                      windNow.data.lng,
                      thumbTilePx,
                      96,
                      thumbFallback ? THUMB_FALLBACK_ZOOM : undefined,
                    ).map((tile) => (
                      // eslint-disable-next-line @next/next/no-img-element -- tessera statica, next/image non serve
                      <img
                        key={tile.url}
                        src={tile.url}
                        alt=""
                        width={thumbTilePx}
                        height={thumbTilePx}
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                          if (tile.center) setThumbFallbackFor(thumbKey);
                        }}
                        className="absolute max-w-none"
                        style={{ left: tile.left, top: tile.top, width: thumbTilePx, height: thumbTilePx }}
                      />
                    ))}
                  </div>
                  <div className="absolute inset-0">
                    <CompassArrow directionDeg={windNow.data.windDirectionDeg} compact overPhoto />
                  </div>
                </button>
              </section>
            )}
          </div>

          {data.thunder && <ThunderAlertCard alert={data.thunder} hourOffset={hourOffset} />}
          {data.rain ? (
            <RainAlertCard alert={data.rain} hourOffset={hourOffset} />
          ) : (
            data.lightRain && <RainAlertCard alert={data.lightRain} hourOffset={hourOffset} />
          )}

          {daySun && (
            <p className="tabular flex items-center justify-center gap-3 text-[12px] text-ink-2">
              <span>Alba {daySun.sunrise}</span>
              <span className="text-ink-3" aria-hidden>
                ·
              </span>
              <span>Tramonto {daySun.sunset}</span>
            </p>
          )}

          {/* Dati principali: label → valore → unità → contesto */}
          <section className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line">
            <Metric
              label="Onda"
              info="onda"
              value={data.waveHeightM !== null ? data.waveHeightM.toFixed(1) : "—"}
              unit="m"
              context={data.periodS !== null ? `periodo ${data.periodS.toFixed(0)}s` : undefined}
            />
            <Metric
              label="Vento"
              info="vento"
              value={data.windSpeedKt !== null ? String(Math.round(data.windSpeedKt)) : "—"}
              unit="kt"
              context={data.windClassification ?? undefined}
            />
            <Metric
              label="Energia"
              info="energia"
              value={data.energyKj !== null ? String(Math.round(data.energyKj)) : "—"}
              unit="kJ"
              context={data.energyKj !== null && isHeavyEnergy(data.energyKj) ? "mare pesante" : undefined}
              alert={data.energyKj !== null && isHeavyEnergy(data.energyKj)}
            />
            <Metric
              label="Acqua"
              info="acqua"
              value={data.waterTempC !== null ? String(data.waterTempC) : "—"}
              unit="°C"
              context={data.wetsuit ? (WETSUIT_LABEL[data.wetsuit] ?? data.wetsuit) : undefined}
            />
            {isFeatureUnlocked("cloudsRain", loggedIn) && (
              <>
                <Metric
                  label="Nuvole"
                  value={data.cloudCoverPct !== null ? String(Math.round(data.cloudCoverPct)) : "—"}
                  unit="%"
                />
                {/* mm previsti nell'ora: i dati aperti non danno la probabilità % */}
                <Metric
                  label="Pioggia"
                  value={data.precipitationMm !== null ? data.precipitationMm.toFixed(1) : "—"}
                  unit="mm"
                  context="nell'ora"
                />
              </>
            )}
          </section>

          {data.seaCondition && (
            <div className="rounded-xl border border-line bg-card/70 px-3 py-2">
              <WithInfo term="condizioneMare">
                {(infoButton) => (
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] text-ink-3">
                      Condizione mare
                      {infoButton}
                    </span>
                    <span className="text-[13px] font-semibold text-ink">
                      {data.seaCondition && SEA_CONDITION_LABEL[data.seaCondition]}
                    </span>
                  </div>
                )}
              </WithInfo>
            </div>
          )}

          <BestWindowCard state={bestWindow} />

          <SpotReviewsPreview state={reviewsPreview} loggedIn={loggedIn} />

          <div className="flex flex-col gap-2">
            {reviewsPreview.total > 0 && (
              <SheetNavRow label={`Tutte le recensioni (${reviewsPreview.total})`} onClick={() => setView("reviews")} />
            )}
            <SheetNavRow label="Dettaglio orario" hint="ora per ora" onClick={() => setView("hourly")} />
          </div>

          {session && <StartSessionButton spotId={spotId} spotName={spotName} session={session} />}

          {/* ripiego automatico di un modello meteo: mai silenzioso. Neutro, non usa i colori del rischio. */}
          {modelStatus.fallbackNotice && (
            <p role="status" className="rounded-xl border border-line px-3 py-2 text-[12px] leading-snug text-ink-2">
              <span className="font-semibold text-ink">Modello di riserva.</span> {modelStatus.fallbackNotice}
            </p>
          )}
          {/* dati fermi: solo informativo, i semafori non cambiano. Neutro, non usa i colori del rischio. */}
          {modelStatus.staleNotice && (
            <p role="status" className="rounded-xl border border-line px-3 py-2 text-[12px] leading-snug text-ink-2">
              <span className="font-semibold text-ink">{modelStatus.staleNotice.split(":")[0]}</span>:
              {modelStatus.staleNotice.slice(modelStatus.staleNotice.indexOf(":") + 1)}
            </p>
          )}
          {(modelStatus.bulletin || modelStatus.processed) && (
            <p className="text-[11px] leading-snug text-ink-3">
              {[modelStatus.bulletin, modelStatus.processed].filter(Boolean).join(" · ")} (ora italiana)
            </p>
          )}

          <div className="border-t border-line pt-3">
            <WithInfo term="affidabilita">
              {(infoButton) => (
                <footer className="flex items-center justify-between text-[11px] text-ink-3">
                  <span className="flex items-center gap-1.5">
                    Affidabilità
                    {infoButton}
                    <span className="flex gap-0.5" aria-label={`Affidabilità ${data.reliability}`}>
                      {[1, 2, 3].map((i) => (
                        <span
                          key={i}
                          className={`h-1 w-3.5 rounded-full ${
                            i <= RELIABILITY_DOTS[data.reliability] ? "bg-accent-soft" : "bg-line"
                          }`}
                        />
                      ))}
                    </span>
                  </span>
                  {modelStatus.updatedAgo && <span className="tabular">{modelStatus.updatedAgo}</span>}
                </footer>
              )}
            </WithInfo>
            {/* solo informativo, testo neutro: non usa i colori del rischio e non cambia i semafori.
                Orizzonte + accordo sul vento (S2). Le onde (Copernicus vs WAM) hanno uno scarto fisso
                da capire prima con le prove sul campo (decisione dell'autore 24/10); i dati restano nel DB. */}
            <WithInfo term="accordo">
              {(infoButton) => (
                <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-ink-2">
                  {forecastConfidence(data.agreement.wind, data.reliability).text}
                  {infoButton}
                </p>
              )}
            </WithInfo>
            {/* citazione obbligatoria delle fonti dati (CC BY 4.0 / dati aperti), vedi credits.ts */}
            <p className="mt-2 text-[10px] leading-snug text-ink-3">
              Dati meteo e mare:{" "}
              {DATA_CREDITS.map((c, i) => (
                <span key={c.label}>
                  {i > 0 && ", "}
                  <a href={c.url} target="_blank" rel="noopener" className="underline hover:text-ink-2">
                    {c.label}
                  </a>
                </span>
              ))}
              . {DATA_LICENSE_TEXT} {MODEL_HORIZONS_TEXT}
            </p>
            <Link href="/come-calcoliamo" className="mt-2 inline-block text-[12px] font-medium text-accent hover:underline">
              Come calcoliamo il semaforo →
            </Link>
          </div>
        </div>
      )}
    </SheetShell>
  );
}

/**
 * "Sto entrando in acqua": nasce il diario sessioni per questo spot (vedi
 * useSession.ts) — nascosto del tutto se c'è già una sessione in corso da
 * qualunque parte (un utente non può essere in acqua in due posti), con una
 * nota che spiega perché invece di sparire senza spiegazioni.
 */
function StartSessionButton({
  spotId,
  spotName,
  session,
}: {
  spotId: number;
  spotName: string;
  session: SessionState;
}) {
  const [starting, setStarting] = useState(false);

  if (session.active) {
    if (session.active.spotId === spotId) return null;
    return (
      <p className="rounded-xl border border-line bg-card/70 px-3 py-2.5 text-[12px] text-ink-3">
        Hai già una sessione in corso a <strong className="text-ink-2">{session.active.spotName}</strong>.
      </p>
    );
  }

  return (
    <button
      type="button"
      onClick={async () => {
        setStarting(true);
        await session.start({ id: spotId, name: spotName });
        setStarting(false);
      }}
      disabled={starting || session.loading}
      className="flex items-center justify-center gap-2 rounded-xl bg-accent py-2.5 text-[13px] font-semibold text-on-accent transition-colors hover:bg-accent-hover disabled:opacity-50"
    >
      {starting ? "Un attimo…" : "Sto entrando in acqua"}
    </button>
  );
}
