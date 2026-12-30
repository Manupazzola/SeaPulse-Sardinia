"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MapView, type ZoneMode } from "@/components/home/MapView";
import { MapSkeleton } from "@/components/home/MapSkeleton";
import { GeolocationBanner } from "@/components/home/GeolocationBanner";
import { TopSpotsPill } from "@/components/home/TopSpotsPill";
import { useIsCalibrationAdmin } from "@/lib/calibration/useIsCalibrationAdmin";
import { useArchivedSpots } from "@/lib/home/useArchivedSpots";
import { StatusBanner } from "@/components/home/StatusBanner";
import { LoadError } from "@/components/ui/Notice";
import { useModelStatus } from "@/lib/home/useModelStatus";
import { HourSlider, HOUR_OFFSET_MAX, HOUR_OFFSET_MIN } from "@/components/home/HourSlider";
import { isSkyMode, ZoneModeToggle } from "@/components/home/ZoneModeToggle";
import { CloudLegend, RainLegend, WaveLegend, WindLegend } from "@/components/home/MapLegend";
import { SpotSheet, type SheetView } from "@/components/home/SpotSheet";
import { SessionPill } from "@/components/home/SessionPill";
import { ThemeToggle } from "@/components/home/ThemeToggle";
import { AccountButton } from "@/components/home/AccountButton";
import { AuthModal } from "@/components/home/AuthModal";
import { useHomeData, type HomeSpot } from "@/lib/home/useHomeData";
import { useTemperaturePoints } from "@/lib/home/useTemperaturePoints";
import { useUserLocation } from "@/lib/home/useUserLocation";
import { useAuth } from "@/lib/home/useAuth";
import { useProfile } from "@/lib/home/useProfile";
import { useSession } from "@/lib/home/useSession";
import { useFavorites } from "@/lib/home/useFavorites";
import { usePushAlerts } from "@/lib/push/usePushAlerts";
import { SPOT_PARAM, spotFromSearch } from "@/lib/home/spotLink";
import { useSpotDetail } from "@/lib/home/useSpotDetail";
import { useIsDesktop } from "@/lib/home/useIsDesktop";
import { useIsClient } from "@/lib/home/useIsClient";
import { useWeatherGrid } from "@/lib/home/useWeatherGrid";
import { useWaveLayer } from "@/lib/home/useWaveLayer";
import { hourOffsetToTimestamp } from "@/lib/home/hourOffset";
import { dayIndexFromNow, trackEvent } from "@/lib/analytics/analytics";
import { t } from "@/lib/i18n/t";

export default function Home() {
  const [hourOffset, setHourOffset] = useState(0);
  const [chosenZoneMode, setZoneMode] = useState<ZoneMode>("wind");
  const [selectedSpot, setSelectedSpot] = useState<HomeSpot | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [sliderOpen, setSliderOpen] = useState(false);
  const [sheetView, setSheetView] = useState<SheetView>("main");
  const { spots, zones, loading, error } = useHomeData(hourOffset);
  const temperaturePoints = useTemperaturePoints(hourOffset);
  const geo = useUserLocation();
  const { user } = useAuth();
  // Spot archiviati (0032): solo l'admin li vede, sulla mappa e con un colore diverso.
  const archivedSpots = useArchivedSpots(useIsCalibrationAdmin(user));
  const mapSpots = useMemo(
    () => (spots && archivedSpots.length > 0 ? [...spots, ...archivedSpots] : spots),
    [spots, archivedSpots],
  );
  // Appena si accede (login o sessione ritrovata all'apertura) la mappa mostra le onde
  // (scelta dell'autore 29/10); dopo resta il livello scelto. Aggiornato in render, non in un effetto.
  const userId = user?.id ?? null;
  const [seenUserId, setSeenUserId] = useState<string | null>(null);
  if (userId !== seenUserId) {
    setSeenUserId(userId);
    if (userId && !seenUserId) setZoneMode("wave");
  }
  // Uscendo dall'account il livello nuvole/pioggia (solo registrati) torna al vento.
  const zoneMode: ZoneMode = !user && isSkyMode(chosenZoneMode) ? "wind" : chosenZoneMode;
  // profilo pubblico creato/sincronizzato appena c'è un utente, anche senza aprire la scheda account
  const profileState = useProfile(user);
  const session = useSession(user);
  // "I tuoi spot": stella nella scheda, sezione in cima a "Dove vado?", pallino con la stella sulla mappa
  const favorites = useFavorites(user);
  // avvisi sui preferiti (notifiche push) su questo dispositivo
  const pushAlerts = usePushAlerts(user);
  const spotDetail = useSpotDetail(selectedSpot?.id ?? null, hourOffset, !!user);
  const isDesktop = useIsDesktop();
  // stato dell'ultimo giro della pipeline: una richiesta sola, usata dall'avviso sulla mappa e dalla scheda spot
  const modelStatus = useModelStatus();
  // Pillola dell'ora nascosta con una scheda spot aperta:
  // - nel dettaglio orario (copre già i 7 giorni da adesso, l'ora scelta lì non conta)
  //   e nelle recensioni (non dipendono dall'ora);
  // - sempre su telefono: coprirebbe la scheda, l'ora si cambia dentro la scheda (HourStepper).
  const hideSlider = !!selectedSpot && (sheetView === "hourly" || sheetView === "reviews" || !isDesktop);
  // Funzionale: tocchi rapidi su − / + contano tutti anche prima del re-render.
  const stepHour = useCallback(
    (delta: number) => setHourOffset((h) => Math.min(HOUR_OFFSET_MAX, Math.max(HOUR_OFFSET_MIN, h + delta))),
    [],
  );
  // Vento e nuvole usano la stessa griglia: una sola richiesta per entrambi.
  const grid = useWeatherGrid(zoneMode !== "wave");
  const waves = useWaveLayer(zoneMode === "wave");

  const handleSpotClick = useCallback((spot: HomeSpot) => {
    setSelectedSpot(spot);
    trackEvent("spot_open", { spot: spot.name });
  }, []);

  // Link diretto `/?spot=<slug>` (tocco su una notifica): apre la scheda appena
  // ci sono gli spot, una volta sola. Scelta in render, come il livello mappa
  // sopra; l'indirizzo si legge solo nel browser (home statica, errore #418).
  const isClient = useIsClient();
  const [linkChecked, setLinkChecked] = useState(false);
  const [linkedSpot, setLinkedSpot] = useState<HomeSpot | null>(null);
  if (isClient && spots && !linkChecked) {
    setLinkChecked(true);
    const linked = spotFromSearch(window.location.search, spots);
    if (linked) {
      setLinkedSpot(linked);
      setSelectedSpot(linked);
    }
  }
  // poi via il parametro dall'indirizzo (un ricaricamento non riapre la scheda) e conteggio dell'apertura
  useEffect(() => {
    if (!linkChecked) return;
    const url = new URL(window.location.href);
    if (url.searchParams.has(SPOT_PARAM)) {
      url.searchParams.delete(SPOT_PARAM);
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    }
    if (linkedSpot) trackEvent("spot_open", { spot: linkedSpot.name });
  }, [linkChecked, linkedSpot]);

  // Analytics: solo quando cambia il giorno guardato, non a ogni ora dello slider.
  const day = dayIndexFromNow(hourOffset);
  const lastDay = useRef(day);
  useEffect(() => {
    if (lastDay.current === day) return;
    lastDay.current = day;
    trackEvent("day_change", { giorni: day });
  }, [day]);

  return (
    // Mappa sempre a piena altezza/larghezza, mobile e desktop: niente più
    // barra bassa dedicata che lasciava vedere lo sfondo pagina sotto la
    // mappa (banda chiara ben visibile in tema chiaro, segnalata
    // dall'utente). La pillola dell'ora ora galleggia sopra tutto (z-30,
    // più della scheda spot a z-20 in SheetShell) invece di vivere fuori
    // dalla mappa — le schede riservano lo spazio in fondo apposta (vedi
    // SheetShell/HourlyDetailView/WindCompassView) così il loro contenuto
    // non ci finisce sotto.
    <div className="relative h-dvh">
      {loading || !spots || !zones ? (
        <MapSkeleton />
      ) : (
        <MapView
          spots={mapSpots ?? spots}
          zones={zones}
          zoneMode={zoneMode}
          temperaturePoints={temperaturePoints ?? []}
          weatherGrid={grid.grid}
          waveGrid={waves.grid}
          coastline={waves.coast}
          gridHour={hourOffsetToTimestamp(hourOffset).slice(0, 13)}
          userLocation={geo.location}
          onSpotClick={handleSpotClick}
          favoriteSpotIds={favorites.ids}
        />
      )}

      <div className="absolute left-3 top-3 z-10 flex gap-2">
        <ThemeToggle />
        <AccountButton user={user} onClick={() => setAuthOpen(true)} />
      </div>

      {geo.status === "idle" && <GeolocationBanner onAllow={geo.request} onDismiss={geo.dismiss} />}

      {/* "Dove vado?": in alto al centro (a sinistra tema/account, a destra lo zoom);
          nascosta mentre c'è il banner della posizione, che occupa la stessa fascia. Aperto sta sopra
          a legenda e slider (z-30); chiuso resta sotto alla finestra account. */}
      {geo.status !== "idle" && (
        <div className="absolute left-1/2 top-2 z-20 -translate-x-1/2 has-[[aria-expanded=true]]:z-40">
          <TopSpotsPill
            spots={spots}
            hourOffset={hourOffset}
            onSelectSpot={handleSpotClick}
            favoriteIds={user && favorites.ready ? favorites.ids : null}
            position={geo.current}
            onRefreshPosition={geo.refresh}
            alerts={user ? { on: pushAlerts.subscribed, onOpen: () => setAuthOpen(true) } : undefined}
          />
        </div>
      )}

      {/* Offline o dati fermi: sotto la fascia dei bottoni (più giù finché c'è la domanda sulla posizione).
          Con una scheda spot aperta tace: lo stesso avviso è dentro la scheda, sopra i semafori. */}
      {!selectedSpot && (
        <StatusBanner
          staleNotice={modelStatus.staleNotice}
          className={`absolute inset-x-3 z-10 mx-auto max-w-md ${geo.status === "idle" ? "top-32" : "top-14"}`}
        />
      )}

      {error && (
        <div className="absolute inset-x-3 bottom-24 z-10 mx-auto max-w-md rounded-xl border border-line bg-panel/95 px-4 py-3 shadow-[0_8px_28px_rgb(0_0_0/0.45)] backdrop-blur">
          <LoadError title={t("home.error.title")} detail={error} note={t("error.noLight")} />
        </div>
      )}

      {selectedSpot && (
        <SpotSheet
          spotId={selectedSpot.id}
          spotName={selectedSpot.name}
          detail={spotDetail}
          modelStatus={modelStatus}
          hourOffset={hourOffset}
          loggedIn={!!user}
          onLoginRequest={() => setAuthOpen(true)}
          onClose={() => setSelectedSpot(null)}
          variant={isDesktop ? "panel" : "sheet"}
          session={user ? session : undefined}
          favorite={
            user
              ? {
                  active: favorites.ids.has(selectedSpot.id),
                  ready: favorites.ready,
                  failed: favorites.failedSpotId === selectedSpot.id,
                  onToggle: () => void favorites.toggle(selectedSpot.id),
                }
              : undefined
          }
          onViewChange={setSheetView}
          onHourStep={stepHour}
          onHourChange={setHourOffset}
        />
      )}

      {/* Bottone livelli + legenda scivolano giù e svaniscono:
          - con la scheda di uno spot aperta (ci starebbero sopra, e lì non servono);
          - sul telefono (< 768px) mentre lo slider è aperto: largo il 92% dello
            schermo e alto 80px, passerebbe loro sopra (misurato su iPhone 13).
          Tornano con un piccolo ritardo, dopo che lo slider ha iniziato a stringersi. */}
      <div
        className={`absolute left-3 z-20 bottom-[calc(env(safe-area-inset-bottom)+12px)] transition-[opacity,translate] duration-200 ease-out motion-reduce:transition-none ${
          selectedSpot
            ? "pointer-events-none translate-y-2 opacity-0"
            : sliderOpen
              ? "max-md:pointer-events-none max-md:translate-y-2 max-md:opacity-0"
              : "delay-150"
        }`}
      >
        <ZoneModeToggle
          mode={zoneMode}
          onChange={setZoneMode}
          loggedIn={!!user}
          onLoginRequest={() => setAuthOpen(true)}
          above={
            zoneMode === "cloud" ? (
              <CloudLegend loading={grid.loading} error={grid.error} />
            ) : zoneMode === "rain" ? (
              <RainLegend loading={grid.loading} error={grid.error} />
            ) : zoneMode === "wind" ? (
              <WindLegend loading={grid.loading} error={grid.error} />
            ) : (
              <WaveLegend loading={waves.loading} error={waves.error} />
            )
          }
        />
      </div>

      {session.active && (
        <div className="absolute right-3 z-20 bottom-[calc(env(safe-area-inset-bottom)+12px)]">
          <SessionPill session={session.active} onEnd={session.end} />
        </div>
      )}

      {/* pointer-events-none sul contenitore intera-larghezza: da solo
          intercetterebbe i click anche nelle zone vuote ai lati della
          pillola (z-30 sopra al toggle vento/onde a z-20 sotto), bloccandolo
          — riattivato solo sulla pillola vera e propria col figlio diretto. */}
      <div
        className={`absolute inset-x-0 z-30 flex justify-center bottom-[calc(env(safe-area-inset-bottom)+12px)] pointer-events-none transition-[opacity,translate] duration-200 ease-out motion-reduce:transition-none ${
          hideSlider ? "translate-y-2 opacity-0" : "[&>*]:pointer-events-auto"
        }`}
      >
        <HourSlider hourOffset={hourOffset} onChange={setHourOffset} onExpandedChange={setSliderOpen} />
      </div>

      {/* Aperto solo su tap del bottone account: nessun prompt di login
          automatico, come richiesto in origine. */}
      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        user={user}
        profile={profileState}
        pushAlerts={pushAlerts}
        favoritesCount={favorites.ids.size}
      />
    </div>
  );
}
