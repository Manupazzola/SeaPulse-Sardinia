"use client";

import { useCallback, useState } from "react";
import { MapView } from "@/components/home/MapView";
import { MapSkeleton } from "@/components/home/MapSkeleton";
import { GeolocationBanner } from "@/components/home/GeolocationBanner";
import { HourSlider } from "@/components/home/HourSlider";
import { SportSelector } from "@/components/home/SportSelector";
import { SpotSheet } from "@/components/home/SpotSheet";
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

        {geo.status === "idle" && (
          <GeolocationBanner onAllow={geo.request} onDismiss={geo.dismiss} />
        )}

        {error && (
          <div className="absolute bottom-3 left-3 right-3 z-10 rounded-xl bg-red-50 text-red-700 text-sm px-4 py-3 shadow">
            Non riesco a caricare i dati meteo-mare al momento: {error}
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

      <div className="shrink-0 border-t border-neutral-200 bg-white">
        <HourSlider hourOffset={hourOffset} onChange={setHourOffset} />
        <SportSelector value={sport} onChange={setSport} />
      </div>
    </div>
  );
}
