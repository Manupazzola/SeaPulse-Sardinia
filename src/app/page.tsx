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
    <div className="flex h-dvh flex-col">
      {/* Mappa sempre a piena larghezza, mobile e desktop: nessun pannello
          strutturale fisso — su desktop la scheda spot diventa un pannello
          agganciato a sinistra (variant="panel" in SheetShell) invece del
          bottom sheet, ma compare solo quando selectedSpot è valorizzato,
          stessa logica di apertura del mobile. */}
      <div className="relative flex-1 min-h-0">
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

        {geo.status === "idle" && (
          <GeolocationBanner onAllow={geo.request} onDismiss={geo.dismiss} />
        )}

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
      </div>

      {/* Fuori dal contenitore mappa apposta: la scheda spot copre solo
          quell'area (absolute al suo interno), quindi qui la pillola ora
          resta sempre raggiungibile anche a scheda aperta — si può scorrere
          le fasce orarie mentre si guardano i dati di uno spot. Su desktop
          il pannello è agganciato a sinistra e non arriva mai qui in basso,
          quindi la stessa barra funziona identica in entrambi i layout.
          Sfondo trasparente apposta (niente più bg-panel/border-t): la
          "raggiungibilità" dipende dalla posizione nel DOM (fuori dalla
          mappa), non da uno sfondo pieno — che creava una banda bianca ben
          visibile sotto la mappa, segnalata dall'utente. */}
      <div className="flex shrink-0 justify-center pb-[calc(env(safe-area-inset-bottom)+10px)] pt-2.5">
        <HourSlider hourOffset={hourOffset} onChange={setHourOffset} />
      </div>

      {/* Mai aperto da solo: solo su tap del bottone account (nessun prompt
          di login automatico se non loggati, come richiesto). */}
      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} user={user} surfLevel={surfLevel} />
    </div>
  );
}
