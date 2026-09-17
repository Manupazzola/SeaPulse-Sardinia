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

export default function Home() {
  const [hourOffset, setHourOffset] = useState(0);
  const [sport, setSport] = useLastSport();
  const [level, setLevel] = useSurfLevel();
  const [selectedSpot, setSelectedSpot] = useState<HomeSpot | null>(null);
  const { spots, zones, loading, error } = useHomeData(hourOffset);
  const geo = useUserLocation();
  const spotDetail = useSpotDetail(selectedSpot?.id ?? null, hourOffset, level);

  const handleSpotClick = useCallback((spot: HomeSpot) => setSelectedSpot(spot), []);

  return (
    <div className="h-dvh flex flex-col">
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

        <div className="absolute left-3 top-3 z-10">
          <ThemeToggle />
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
          spot, come prima del redesign a "isola". */}
      <div className="shrink-0 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)]">
        <div className="flex justify-center pt-2.5">
          <HourSlider hourOffset={hourOffset} onChange={setHourOffset} />
        </div>
        <SportSelector value={sport} onChange={setSport} />
      </div>
    </div>
  );
}
