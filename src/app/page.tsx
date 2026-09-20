"use client";

import { useCallback, useState } from "react";
import { MapView } from "@/components/home/MapView";
import { MapSkeleton } from "@/components/home/MapSkeleton";
import { GeolocationBanner } from "@/components/home/GeolocationBanner";
import { HourSlider } from "@/components/home/HourSlider";
import { SportSelector } from "@/components/home/SportSelector";
import { SpotSheet } from "@/components/home/SpotSheet";
import { ThemeToggle } from "@/components/home/ThemeToggle";
import { useHomeData, type HomeSpot } from "@/lib/home/useHomeData";
import { useUserLocation } from "@/lib/home/useUserLocation";
import { useLastSport } from "@/lib/home/sportFilter";
import { useSurfLevel } from "@/lib/home/surfLevel";
import { useSpotDetail } from "@/lib/home/useSpotDetail";
import { useIsDesktop } from "@/lib/home/useIsDesktop";

export default function Home() {
  const [hourOffset, setHourOffset] = useState(0);
  const [sport, setSport] = useLastSport();
  const [level, setLevel] = useSurfLevel();
  const [selectedSpot, setSelectedSpot] = useState<HomeSpot | null>(null);
  const { spots, zones, loading, error } = useHomeData(hourOffset);
  const geo = useUserLocation();
  const spotDetail = useSpotDetail(selectedSpot?.id ?? null, hourOffset, level);
  const isDesktop = useIsDesktop();

  const handleSpotClick = useCallback((spot: HomeSpot) => setSelectedSpot(spot), []);

  return (
    <div className="flex h-dvh flex-col lg:flex-row">
      {/* Pannello laterale fisso (solo desktop): ospita i controlli che su
          mobile vivono nella barra bassa (isola ora + selettore sport) più
          il contenuto della scheda spot — mai un bottom sheet su schermo
          largo, la mappa resta piena e la scheda è un pannello strutturale. */}
      {isDesktop && (
        <aside className="flex w-[400px] shrink-0 flex-col border-r border-line bg-panel">
          <div className="flex shrink-0 items-center justify-between px-4 pb-3 pt-4">
            <h1 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">SeaPulse</h1>
            <ThemeToggle />
          </div>

          <div className="flex justify-center pb-1">
            <HourSlider hourOffset={hourOffset} onChange={setHourOffset} />
          </div>
          <SportSelector value={sport} onChange={setSport} />

          <div className="sp-scroll mt-3 min-h-0 flex-1 overflow-y-auto">
            {selectedSpot ? (
              <SpotSheet
                spotId={selectedSpot.id}
                spotName={selectedSpot.name}
                detail={spotDetail}
                level={level}
                onLevelChange={setLevel}
                onClose={() => setSelectedSpot(null)}
                variant="panel"
              />
            ) : (
              <SidebarEmptyState sport={sport} />
            )}
          </div>
        </aside>
      )}

      <div className="relative flex-1 min-h-0">
        {loading || !spots || !zones ? (
          <MapSkeleton />
        ) : (
          <MapView
            spots={spots}
            zones={zones}
            sport={sport}
            userLocation={geo.location}
            onSpotClick={handleSpotClick}
          />
        )}

        {!isDesktop && (
          <div className="absolute left-3 top-3 z-10">
            <ThemeToggle />
          </div>
        )}

        {geo.status === "idle" && (
          <GeolocationBanner onAllow={geo.request} onDismiss={geo.dismiss} />
        )}

        {error && (
          <div className="absolute inset-x-3 bottom-3 z-10 rounded-xl border border-risk-red/40 bg-panel/95 px-4 py-3 text-sm text-ink-2 shadow-[0_8px_28px_rgb(0_0_0/0.45)] backdrop-blur">
            <span className="font-semibold text-risk-red">Dati non disponibili</span> — non riesco a
            caricare il meteo-mare al momento: {error}
          </div>
        )}

        {!isDesktop && selectedSpot && (
          <SpotSheet
            spotId={selectedSpot.id}
            spotName={selectedSpot.name}
            detail={spotDetail}
            level={level}
            onLevelChange={setLevel}
            onClose={() => setSelectedSpot(null)}
          />
        )}
      </div>

      {/* Fuori dal contenitore mappa apposta: la scheda spot copre solo
          quell'area (absolute, bottom:0 al suo interno), quindi qui la
          pillola ora resta sempre raggiungibile anche a scheda aperta —
          si può scorrere le fasce orarie mentre si guardano i dati di uno
          spot, come prima del redesign a "isola". Solo mobile: su desktop
          gli stessi controlli vivono nell'aside. */}
      {!isDesktop && (
        <div className="shrink-0 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)]">
          <div className="flex justify-center pt-2.5">
            <HourSlider hourOffset={hourOffset} onChange={setHourOffset} />
          </div>
          <SportSelector value={sport} onChange={setSport} />
        </div>
      )}
    </div>
  );
}

function SidebarEmptyState({ sport }: { sport: "surf" | "kayak" }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 px-8 text-center">
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden className="text-ink-3">
        <path
          d="M12 21s7-6.1 7-11.5A7 7 0 0 0 5 9.5C5 14.9 12 21 12 21Z"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="9.3" r="2.4" stroke="currentColor" strokeWidth="1.4" />
      </svg>
      <p className="text-[13px] leading-snug text-ink-3">
        {sport === "surf"
          ? "Seleziona uno spot sulla mappa per vedere le condizioni in dettaglio."
          : "Le zone kayak mostrano vento e direzione direttamente sui marker della mappa."}
      </p>
    </div>
  );
}
