"use client";

import { useCallback, useState } from "react";
import { MapView } from "@/components/home/MapView";
import { MapSkeleton } from "@/components/home/MapSkeleton";
import { GeolocationBanner } from "@/components/home/GeolocationBanner";
import { HourSlider } from "@/components/home/HourSlider";
import { SpotSheet } from "@/components/home/SpotSheet";
import { ThemeToggle } from "@/components/home/ThemeToggle";
import { AccountButton } from "@/components/home/AccountButton";
import { AuthModal } from "@/components/home/AuthModal";
import { useHomeData, type HomeSpot } from "@/lib/home/useHomeData";
import { useUserLocation } from "@/lib/home/useUserLocation";
import { useAuth } from "@/lib/home/useAuth";
import { useSpotDetail } from "@/lib/home/useSpotDetail";
import { useIsDesktop } from "@/lib/home/useIsDesktop";

export default function Home() {
  const [hourOffset, setHourOffset] = useState(0);
  const [selectedSpot, setSelectedSpot] = useState<HomeSpot | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const { spots, zones, loading, error } = useHomeData(hourOffset);
  const geo = useUserLocation();
  const { user, surfLevel } = useAuth();
  const spotDetail = useSpotDetail(selectedSpot?.id ?? null, hourOffset, surfLevel);
  const isDesktop = useIsDesktop();

  const handleSpotClick = useCallback((spot: HomeSpot) => setSelectedSpot(spot), []);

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
          onClose={() => setSelectedSpot(null)}
          variant={isDesktop ? "panel" : "sheet"}
        />
      )}

      <div className="absolute inset-x-0 z-30 flex justify-center bottom-[calc(env(safe-area-inset-bottom)+12px)]">
        <HourSlider hourOffset={hourOffset} onChange={setHourOffset} />
      </div>

      {/* Mai aperto da solo: solo su tap del bottone account (nessun prompt
          di login automatico se non loggati, come richiesto). */}
      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} user={user} surfLevel={surfLevel} />
    </div>
  );
}
