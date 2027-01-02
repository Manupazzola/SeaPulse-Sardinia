"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { SpotDetailState } from "@/lib/home/useSpotDetail";
import { useHourlySpotDetail } from "@/lib/home/useHourlySpotDetail";
import { useWindNow } from "@/lib/home/useWindNow";
import { THUMB_FALLBACK_ZOOM, thumbTiles } from "@/lib/home/photoTiles";
import { useBestWindow } from "@/lib/home/useBestWindow";
import type { SessionState } from "@/lib/home/useSession";
import { surfLevelLabel, SURF_LEVELS } from "@/lib/home/surfLevel";
import { isHeavyEnergy } from "@/lib/engine/energy";
import type { RiskColor, SeaCondition } from "@/lib/supabase/enums";
import type { ForecastReliability } from "@/lib/engine/reliability";
import { forecastConfidence } from "@/lib/engine/forecastConfidence";
import { HourlyDetailView } from "./HourlyDetailView";
import { WindCompassView } from "./WindCompassView";
import { CompassArrow } from "./CompassArrow";
import { BestWindowCard } from "./BestWindowCard";
import { LockedView } from "./LockedView";
import { isFeatureUnlocked } from "@/lib/home/featureGates";
import { daySunLabels } from "@/lib/home/daylightLabel";
import { SheetShell, SheetNavRow } from "./SheetUi";
import { Metric } from "@/components/ui/Metric";
import { Card } from "@/components/ui/Card";
import { Tag } from "@/components/ui/Chip";
import { buttonClass } from "@/components/ui/Button";
import { HourStepper } from "./HourStepper";
import { RainAlertCard } from "./RainAlertCard";
import { ThunderAlertCard } from "./ThunderAlertCard";
import { WithInfo } from "./InfoTip";
import { DATA_CREDITS_SHORT, SOURCES_PATH } from "@/lib/home/credits";
import { PRIVACY_PATH, TERMS_PATH } from "@/lib/legal/controller";
import { ReviewsView, SpotReviewsPreview } from "./SpotReviews";
import { useSpotReviews } from "@/lib/home/useSpotReviews";
import { SpotWebcamsButton, WebcamsView } from "./SpotWebcams";
import { useSpotWebcams } from "@/lib/home/useSpotWebcams";
import { missingModels } from "@/lib/home/modelFallback";
import type { ModelStatusInfo } from "@/lib/home/useModelStatus";
import { useOfflineNotice } from "@/lib/home/useOnline";
import { RiskDot } from "@/components/ui/RiskDot";
import { StarIcon } from "@/components/ui/StarIcon";
import { LoadError, Notice } from "@/components/ui/Notice";
import { formatFixed, t, tParts, type MessageKey } from "@/lib/i18n/t";

export type SheetView = "main" | "hourly" | "satellite" | "reviews" | "webcams";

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
const SEMAFORO: Record<RiskColor, { label: MessageKey; meaning: MessageKey }> = {
  verde: { label: "risk.verde", meaning: "risk.verde.meaning" },
  giallo: { label: "risk.giallo", meaning: "risk.giallo.meaning" },
  rosso: { label: "risk.rosso", meaning: "risk.rosso.meaning" },
};

const RELIABILITY_DOTS: Record<ForecastReliability, number> = { alta: 3, media: 2, bassa: 1 };

/** Codici della muta (motore) → testo del catalogo; un codice sconosciuto si mostra com'è. */
const WETSUIT_KEY: Record<string, MessageKey> = {
  lycra: "wetsuit.lycra",
  shorty_1_5mm: "wetsuit.shorty_1_5mm",
  wetsuit_3_2mm: "wetsuit.wetsuit_3_2mm",
  wetsuit_4_3mm: "wetsuit.wetsuit_4_3mm",
  wetsuit_5_4mm_booties: "wetsuit.wetsuit_5_4mm_booties",
};

function wetsuitLabel(code: string): string {
  const key = WETSUIT_KEY[code];
  return key ? t(key) : code;
}

function seaConditionLabel(condition: SeaCondition): string {
  return t(`sea.${condition}`);
}

type Props = {
  spotId: number;
  spotName: string;
  detail: SpotDetailState;
  /** Stato dell'ultimo giro della pipeline (bollettino, dati fermi, ripiego): letto una volta sola in page.tsx. */
  modelStatus: ModelStatusInfo;
  /** Ora selezionata sullo slider HOME — alimenta anche la bussola vento, che ora segue lo slider. */
  hourOffset: number;
  /** Livello di accesso (featureGates.ts): orari delle finestre migliori,
   *  elenco delle cam e dettaglio orario solo per i registrati; l'ospite vede il lucchetto morbido. */
  loggedIn: boolean;
  /** Apre il login (lucchetti morbidi e stella). */
  onLoginRequest: () => void;
  onClose: () => void;
  /** "sheet" (default, mobile) = bottom sheet flottante; "panel" (desktop) = riempie l'aside. */
  variant?: "sheet" | "panel";
  /** Diario sessioni (solo se loggato — vedi useSession.ts). undefined = utente non loggato, niente bottone. */
  session?: SessionState;
  /** Avvisato a ogni cambio di vista (e "main" alla chiusura): nel dettaglio
   *  orario la pagina nasconde lo slider, lì non serve. */
  onViewChange?: (view: SheetView) => void;
  /** − / + dell'ora dentro la scheda e la vista vento (solo telefono). */
  onHourStep: (delta: number) => void;
  /** Salto diretto a un'ora: barra trascinabile e "Adesso" (solo telefono). */
  onHourChange: (hourOffset: number) => void;
  /** Stella "i tuoi spot" (solo registrati, vedi useFavorites). undefined = ospite: la stella apre il login. */
  favorite?: FavoriteToggle;
};

export type FavoriteToggle = {
  active: boolean;
  /** false finché i preferiti non sono caricati: stella non toccabile. */
  ready: boolean;
  /** L'ultimo salvataggio di questo spot non è riuscito (la stella è già tornata com'era). */
  failed: boolean;
  onToggle: () => void;
};

export function SpotSheet({
  spotId,
  spotName,
  detail,
  modelStatus,
  hourOffset,
  loggedIn,
  onLoginRequest,
  onClose,
  variant = "sheet",
  session,
  onViewChange,
  onHourStep,
  onHourChange,
  favorite,
}: Props) {
  const [view, setView] = useState<SheetView>("main");
  // punto (lat,lng) la cui tessera di dettaglio (zoom 16) manca: si ripiega sullo zoom 15
  const [thumbFallbackFor, setThumbFallbackFor] = useState("");

  useEffect(() => {
    onViewChange?.(view);
    return () => onViewChange?.("main");
  }, [view, onViewChange]);
  const hourlyUnlocked = isFeatureUnlocked("hourlyDetail", loggedIn);
  const hourlyDetail = useHourlySpotDetail(view === "hourly" && hourlyUnlocked ? spotId : null);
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
  const offlineNotice = useOfflineNotice();
  // senza rete conta quello: non sappiamo più nemmeno se i dati sono vecchi
  const statusNotice = offlineNotice ?? modelStatus.staleNotice;
  // anteprima: le 2 più recenti; la vista completa carica a pagine solo quando aperta
  const reviewsPreview = useSpotReviews(spotId, 2);
  const reviewsAll = useSpotReviews(view === "reviews" ? spotId : null, 20);

  const webcams = useSpotWebcams(spotId);

  const { data, loading, error } = detail;
  // livello e frase insieme, così non si contraddicono (forecastConfidence.ts)
  const confidence =
    data && forecastConfidence(data.agreement.wind, data.reliability, missingModels(modelStatus.degraded, hourOffset));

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
  if (view === "hourly" && !hourlyUnlocked) {
    return (
      <LockedView
        spotName={spotName}
        subtitle={t("hourly.subtitle")}
        body={t("lock.hourlyDetail.body")}
        onLoginRequest={onLoginRequest}
        onBack={() => setView("main")}
        variant={variant}
      />
    );
  }
  if (view === "hourly") {
    return (
      <HourlyDetailView spotName={spotName} detail={hourlyDetail} onBack={() => setView("main")} variant={variant} />
    );
  }
  if (view === "webcams" && webcams.length > 0) {
    return (
      <WebcamsView
        spotName={spotName}
        webcams={webcams}
        loggedIn={loggedIn}
        onLoginRequest={onLoginRequest}
        onBack={() => setView("main")}
        variant={variant}
      />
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
        onHourChange={onHourChange}
      />
    );
  }

  return (
    <SheetShell variant={variant}>
      <header className="flex items-start justify-between gap-3 px-4 pt-4">
        <div className="min-w-0">
          <h2 className="truncate text-heading font-semibold text-ink">{spotName}</h2>
          <p className="mt-0.5 type-eyebrow text-ink-3">{t("sheet.kind.surf")}</p>
        </div>
        <div className="-mr-1 flex shrink-0 items-center gap-0.5">
          <SpotWebcamsButton webcams={webcams} loggedIn={loggedIn} onOpen={() => setView("webcams")} />
          <FavoriteStar favorite={favorite} onLoginRequest={onLoginRequest} />
          <button
            type="button"
            onClick={onClose}
            aria-label={t("sheet.close")}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-card-2 hover:text-ink"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
              <path d="m4 4 8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </header>
      {/* neutro, non rosso: è un salvataggio mancato, non un rischio */}
      {favorite?.failed && (
        <p role="status" className="px-4 pt-1 text-right text-caption text-ink-2">
          {t("favorites.error")}
        </p>
      )}

      {/* Telefono: l'ora si cambia qui, sopra i semafori a cui si riferisce,
          invece che con la pillola fluttuante che copriva la scheda. */}
      {variant === "sheet" && (
        <HourStepper
          hourOffset={hourOffset}
          onStep={onHourStep}
          onChange={onHourChange}
          className="mx-4 mt-3 rounded-xl border border-line bg-card/70 px-1.5 py-1.5"
        />
      )}

      {/* con dati già a schermo (stesso spot, altra ora) niente "Carico…": restano finché arrivano i nuovi */}
      {loading && !data && <p className="px-4 py-6 text-body text-ink-3">{t("common.loadingData")}</p>}
      {error && (
        <LoadError className="px-4 py-6" title={t("common.dataUnavailable")} detail={error} note={t("error.noLight")} />
      )}

      {/* Offline o dati fermi: in alto, sopra i semafori a cui si riferisce. Solo informativo:
          i semafori non cambiano. Neutro, non usa i colori del rischio. Con un errore di
          caricamento tace: lo dice già il messaggio sopra. */}
      {statusNotice && !error && <Notice kind={offlineNotice ? "offline" : "stale"} text={statusNotice} className="mx-4 mt-3" />}

      {!error && data?.isMissing && (
        <p className="mx-4 my-4 rounded-xl border border-risk-amber/35 bg-risk-amber/10 px-4 py-3 text-body text-ink-2">
          {t("sheet.missingHour")}
        </p>
      )}

      {!error && data && confidence && !data.isMissing && (
        <div className="flex flex-col gap-3 px-4 pt-3.5 pb-4">
          {/* Verdetto: due riquadri distinti invece di uno con la bussola a
              fianco — provato su richiesta dell'utente. Sinistra semaforo +
              frase, destra la bussola con la foto satellitare, più grande
              di prima (96px, non più 56) ora che ha una foto vera dietro. */}
          <div className="grid grid-cols-[1fr_auto] items-stretch gap-3">
            <Card as="section" padded={false} className="relative min-w-0 p-2.5">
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
                            <span className="w-[68px] shrink-0 type-eyebrow font-semibold text-ink-3">
                              {surfLevelLabel(level)}
                            </span>
                            {verdict ? (
                              <>
                                <RiskDot color={verdict.color} />
                                <span className="text-small font-semibold uppercase tracking-[0.08em] text-ink">
                                  {t(SEMAFORO[verdict.color].label)}
                                </span>
                                <span className="text-caption text-ink-2">{t(SEMAFORO[verdict.color].meaning)}</span>
                                {verdict.vetoTriggered && <Tag tone="danger">{t("risk.veto")}</Tag>}
                                {verdict.nothingToSurf && <Tag>{t(`risk.nothing.${verdict.nothingToSurf}`)}</Tag>}
                                {verdict.capReason && <Tag tone="danger">{t(verdict.capReason)}</Tag>}
                                {verdict.windReason && <Tag tone="danger">{t(verdict.windReason)}</Tag>}
                              </>
                            ) : (
                              <span className="text-caption text-ink-3">— {t("common.noData")}</span>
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
                      <p className="mt-2 text-caption font-medium leading-snug text-risk-red-ink">
                        {t("risk.rosso.caution")}
                      </p>
                    )}
                    {data.summaryPhrase && (
                      <p className="mt-2 border-t border-line pt-2 text-small leading-snug text-ink-2">
                        {data.summaryPhrase}
                      </p>
                    )}
                  </>
                )}
              </WithInfo>
            </Card>

            {windNow.data && !windNow.data.isMissing && windNow.data.windDirectionDeg !== null && (
              <Card as="section" padded={false} className="flex items-center justify-center p-2.5">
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
                  aria-label={t("sheet.windPhoto.aria")}
                  title={t("sheet.windPhoto.title")}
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
              </Card>
            )}
          </div>

          {/* Affidabilità in alto (S3 "5 secondi", 12/11/2026): insieme a semafori e frase
              dice quanto fidarsi, quindi sta nel primo schermo e non in fondo. Solo
              informativa, testo neutro: non usa i colori del rischio e non cambia i semafori.
              Orizzonte + accordo sul vento (S2). Le onde (Copernicus vs WAM) hanno uno scarto
              fisso da capire prima con le prove sul campo (decisione dell'autore 24/10); i
              dati restano nel DB. Aperta a tutti: mai dietro SoftLock (spotSheetOpen.test.ts). */}
          <Card padded={false} className="px-3 py-2">
            <WithInfo term="affidabilita">
              {(infoButton) => (
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 type-eyebrow text-ink-3">
                    {t("sheet.reliability")}
                    {infoButton}
                  </span>
                  <span
                    className="flex items-center gap-2"
                    aria-label={t("sheet.reliability.aria", { level: t(`reliability.${confidence.reliability}`) })}
                  >
                    <span className="flex gap-0.5" aria-hidden>
                      {[1, 2, 3].map((i) => (
                        <span
                          key={i}
                          className={`h-1 w-3.5 rounded-full ${
                            i <= RELIABILITY_DOTS[confidence.reliability] ? "bg-accent-soft" : "bg-line"
                          }`}
                        />
                      ))}
                    </span>
                    <span className="text-small font-semibold text-ink" aria-hidden>
                      {t(`reliability.${confidence.reliability}`)}
                    </span>
                  </span>
                </div>
              )}
            </WithInfo>
            <WithInfo term="accordo">
              {(infoButton) => (
                <p className="mt-1 flex items-center gap-1.5 text-caption leading-snug text-ink-2">
                  {confidence.text}
                  {infoButton}
                </p>
              )}
            </WithInfo>
            {modelStatus.updatedAgo && <p className="mt-1 tabular text-label text-ink-3">{modelStatus.updatedAgo}</p>}
          </Card>

          {data.thunder && <ThunderAlertCard alert={data.thunder} hourOffset={hourOffset} />}
          {data.rain ? (
            <RainAlertCard alert={data.rain} hourOffset={hourOffset} />
          ) : (
            data.lightRain && <RainAlertCard alert={data.lightRain} hourOffset={hourOffset} />
          )}

          {/* Dati principali: label → valore → unità → contesto */}
          <section className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line">
            <Metric
              label={t("metric.wave")}
              info="onda"
              value={data.waveHeightM !== null ? formatFixed(data.waveHeightM) : "—"}
              unit="m"
              context={data.periodS !== null ? t("metric.period", { seconds: Math.round(data.periodS) }) : undefined}
            />
            <Metric
              label={t("metric.wind")}
              info="vento"
              value={data.windSpeedKt !== null ? String(Math.round(data.windSpeedKt)) : "—"}
              unit="kt"
              context={data.windClassification ? t(`wind.${data.windClassification}`) : undefined}
            />
            <Metric
              label={t("metric.energy")}
              info="energia"
              value={data.energyKj !== null ? String(Math.round(data.energyKj)) : "—"}
              unit="kJ"
              context={data.energyKj !== null && isHeavyEnergy(data.energyKj) ? t("metric.heavySea") : undefined}
              alert={data.energyKj !== null && isHeavyEnergy(data.energyKj)}
            />
            <Metric
              label={t("metric.water")}
              info="acqua"
              value={data.waterTempC !== null ? String(data.waterTempC) : "—"}
              unit="°C"
              context={data.wetsuit ? wetsuitLabel(data.wetsuit) : undefined}
            />
            <Metric
              label={t("metric.clouds")}
              value={data.cloudCoverPct !== null ? String(Math.round(data.cloudCoverPct)) : "—"}
              unit="%"
            />
            {/* mm previsti nell'ora: i dati aperti non danno la probabilità % */}
            <Metric
              label={t("metric.rain")}
              value={data.precipitationMm !== null ? formatFixed(data.precipitationMm) : "—"}
              unit="mm"
              context={t("metric.rainInHour")}
            />
          </section>

          {daySun && (
            <p className="tabular flex items-center justify-center gap-3 text-caption text-ink-2">
              <span>{t("common.sunrise", { time: daySun.sunrise })}</span>
              <span className="text-ink-3" aria-hidden>
                ·
              </span>
              <span>{t("common.sunset", { time: daySun.sunset })}</span>
            </p>
          )}

          {data.seaCondition && (
            <Card padded={false} className="px-3 py-2">
              <WithInfo term="condizioneMare">
                {(infoButton) => (
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 type-eyebrow text-ink-3">
                      {t("sheet.seaCondition")}
                      {infoButton}
                    </span>
                    <span className="text-small font-semibold text-ink">
                      {data.seaCondition && seaConditionLabel(data.seaCondition)}
                    </span>
                  </div>
                )}
              </WithInfo>
            </Card>
          )}

          <BestWindowCard state={bestWindow} loggedIn={loggedIn} onLoginRequest={onLoginRequest} />

          <SpotReviewsPreview state={reviewsPreview} loggedIn={loggedIn} />

          <div className="flex flex-col gap-2">
            {reviewsPreview.total > 0 && (
              <SheetNavRow
                label={t("sheet.reviewsAll", { count: reviewsPreview.total })}
                onClick={() => setView("reviews")}
              />
            )}
            <SheetNavRow
              label={t("sheet.hourly")}
              hint={t("sheet.hourly.hint")}
              locked={!hourlyUnlocked}
              onClick={() => setView("hourly")}
            />
          </div>

          {session && <StartSessionButton spotId={spotId} spotName={spotName} session={session} />}

          {/* ripiego automatico di un modello meteo: mai silenzioso. Neutro, non usa i colori del rischio. */}
          {modelStatus.fallbackNotice && (
            <p role="status" className="rounded-xl border border-line px-3 py-2 text-caption leading-snug text-ink-2">
              <span className="font-semibold text-ink">{t("sheet.fallback.title")}</span> {modelStatus.fallbackNotice}
            </p>
          )}
          {(modelStatus.bulletin || modelStatus.processed) && (
            <p className="text-label leading-snug text-ink-3">
              {t("common.italianTime", {
                text: [modelStatus.bulletin, modelStatus.processed].filter(Boolean).join(" · "),
              })}
            </p>
          )}

          <div className="border-t border-line pt-3">
            {/* Avvertenza (18/12/2026): il semaforo è una stima, la decisione resta di chi entra in acqua */}
            <p className="mt-2 text-label leading-snug text-ink-2">
              {t("sheet.legal.safety")}{" "}
              <Link href={TERMS_PATH} className="underline hover:text-ink">
                {t("legal.terms")}
              </Link>
            </p>
            {/* Fonti in forma corta (12/11/2026): le diciture complete richieste dalle licenze sono
                nell'attribuzione della mappa e nella pagina /fonti, vedi credits.ts */}
            <p className="mt-2 text-micro leading-snug text-ink-3">
              {t("sheet.credits.prefix")} {DATA_CREDITS_SHORT}.{" "}
              <Link href={SOURCES_PATH} className="underline hover:text-ink-2">
                {t("sheet.credits.link")}
              </Link>
              {" · "}
              <Link href={PRIVACY_PATH} className="underline hover:text-ink-2">
                {t("legal.privacy")}
              </Link>
            </p>
            <Link href="/come-calcoliamo" className="mt-2 inline-block text-caption font-medium text-accent hover:underline">
              {t("sheet.howWeCalculate")}
            </Link>
          </div>
        </div>
      )}
    </SheetShell>
  );
}

/**
 * Stella "i tuoi spot" accanto alla X. Colore dell'accento, MAI ambra: una
 * stella gialla si confonderebbe col semaforo giallo. All'ospite la stella è
 * vuota e apre il login (i preferiti servono a SeaPulse per ricordarsi di
 * lui), senza lucchetto.
 */
function FavoriteStar({ favorite, onLoginRequest }: { favorite?: FavoriteToggle; onLoginRequest: () => void }) {
  const active = favorite?.active ?? false;
  const label = !favorite ? t("favorites.login") : active ? t("favorites.remove") : t("favorites.add");
  return (
    <button
      type="button"
      onClick={favorite ? favorite.onToggle : onLoginRequest}
      disabled={favorite ? !favorite.ready : false}
      aria-label={label}
      aria-pressed={favorite ? active : undefined}
      title={label}
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-card-2 disabled:opacity-40 ${
        active ? "text-accent" : "text-ink-3 hover:text-ink"
      }`}
    >
      <StarIcon filled={active} />
    </button>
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
      <Card as="div" className="text-caption text-ink-3">
        {tParts("sheet.session.alreadyActive", {
          spot: <strong key="spot" className="text-ink-2">{session.active.spotName}</strong>,
        })}
      </Card>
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
      className={buttonClass({ block: true })}
    >
      {starting ? t("common.wait") : t("sheet.session.start")}
    </button>
  );
}
