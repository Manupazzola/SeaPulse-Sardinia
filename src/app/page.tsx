"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MapView, type ZoneMode } from "@/components/home/MapView";
import { MapSkeleton } from "@/components/home/MapSkeleton";
import { GeolocationBanner } from "@/components/home/GeolocationBanner";
import { HourSlider } from "@/components/home/HourSlider";
import { ZoneModeToggle } from "@/components/home/ZoneModeToggle";
import { SkyLegend, WaveLegend, WindLegend } from "@/components/home/MapLegend";
import { SpotSheet } from "@/components/home/SpotSheet";
import { SessionPill } from "@/components/home/SessionPill";
import { ThemeToggle } from "@/components/home/ThemeToggle";
import { AccountButton } from "@/components/home/AccountButton";
import { AuthModal } from "@/components/home/AuthModal";
import { useHomeData, type HomeSpot } from "@/lib/home/useHomeData";
import { useTemperaturePoints } from "@/lib/home/useTemperaturePoints";
import { useUserLocation } from "@/lib/home/useUserLocation";
import { useAuth } from "@/lib/home/useAuth";
import { useSession } from "@/lib/home/useSession";
import { useSpotDetail } from "@/lib/home/useSpotDetail";
import { useIsDesktop } from "@/lib/home/useIsDesktop";
import { useWeatherGrid } from "@/lib/home/useWeatherGrid";
import { useWaveLayer } from "@/lib/home/useWaveLayer";
import { hourOffsetToTimestamp } from "@/lib/home/hourOffset";

export default function Home() {
  const [hourOffset, setHourOffset] = useState(0);
  const [zoneMode, setZoneMode] = useState<ZoneMode>("wind");
  const [selectedSpot, setSelectedSpot] = useState<HomeSpot | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const { spots, zones, loading, error } = useHomeData(hourOffset);
  const temperaturePoints = useTemperaturePoints(hourOffset);
  const geo = useUserLocation();
  const { user, surfLevel, needsLevelSetup, setSurfLevel } = useAuth();
  const session = useSession(user);
  const spotDetail = useSpotDetail(selectedSpot?.id ?? null, hourOffset, surfLevel, !!user);
  const isDesktop = useIsDesktop();
  // Vento e nuvole usano la stessa griglia: una sola richiesta per entrambi.
  const grid = useWeatherGrid(zoneMode === "sky" || zoneMode === "wind");
  const waves = useWaveLayer(zoneMode === "wave");

  const handleSpotClick = useCallback((spot: HomeSpot) => setSelectedSpot(spot), []);

  // Unica eccezione al "mai un prompt che si apre da solo": un account
  // loggato via Google non ha potuto scegliere un livello (Google non lo
  // sa, vedi useAuth.ts) — va chiesto una volta, non tenuto in silenzio sul
  // default. Un ref, non uno stato, per aprirlo una sola volta a sessione:
  // se l'utente lo chiude senza scegliere, non lo riapriamo da soli di
  // nuovo (resta comunque raggiungibile dal bottone account).
  const autoOpenedForLevelSetup = useRef(false);
  useEffect(() => {
    if (user && needsLevelSetup && !autoOpenedForLevelSetup.current) {
      autoOpenedForLevelSetup.current = true;
      setAuthOpen(true);
    }
  }, [user, needsLevelSetup]);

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
          spots={spots}
          zones={zones}
          zoneMode={zoneMode}
          temperaturePoints={temperaturePoints ?? []}
          weatherGrid={grid.grid}
          waveGrid={waves.grid}
          coastline={waves.coast}
          gridHour={hourOffsetToTimestamp(hourOffset).slice(0, 13)}
          userLocation={geo.location}
          onSpotClick={handleSpotClick}
        />
      )}

      <div className="absolute left-3 top-3 z-10 flex gap-2">
        <ThemeToggle />
        <AccountButton user={user} onClick={() => setAuthOpen(true)} />
      </div>

      {geo.status === "idle" && <GeolocationBanner onAllow={geo.request} onDismiss={geo.dismiss} />}

      {error && (
        <div className="absolute inset-x-3 bottom-3 z-10 rounded-xl border border-risk-red/40 bg-panel/95 px-4 py-3 text-sm text-ink-2 shadow-[0_8px_28px_rgb(0_0_0/0.45)] backdrop-blur">
          <span className="font-semibold text-risk-red">Dati non disponibili</span> — non riesco a
          caricare il meteo-mare al momento: {error}
        </div>
      )}

      {selectedSpot && (
        <SpotSheet
          spotId={selectedSpot.id}
          spotName={selectedSpot.name}
          detail={spotDetail}
          level={surfLevel}
          hourOffset={hourOffset}
          loggedIn={!!user}
          onClose={() => setSelectedSpot(null)}
          variant={isDesktop ? "panel" : "sheet"}
          session={user ? session : undefined}
        />
      )}

      <div className="absolute left-3 z-20 bottom-[calc(env(safe-area-inset-bottom)+12px)]">
        <ZoneModeToggle
          mode={zoneMode}
          onChange={setZoneMode}
          above={
            zoneMode === "sky" ? (
              <SkyLegend loading={grid.loading} error={grid.error} />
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
      <div className="absolute inset-x-0 z-30 flex justify-center bottom-[calc(env(safe-area-inset-bottom)+12px)] pointer-events-none [&>*]:pointer-events-auto">
        <HourSlider hourOffset={hourOffset} onChange={setHourOffset} />
      </div>

      {/* Aperto solo su tap del bottone account, tranne l'eccezione sopra
          (livello mancante dopo un accesso Google). Nessun prompt di login
          automatico se non loggati, come richiesto in origine. */}
      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        user={user}
        surfLevel={surfLevel}
        needsLevelSetup={needsLevelSetup}
        onSetSurfLevel={setSurfLevel}
      />
    </div>
  );
}
