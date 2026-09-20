const METERS_PER_DEGREE_LAT = 111_320;

/**
 * Miniatura satellitare statica (Esri World Imagery "export", stesso
 * servizio gratuito senza API key già usato per il basemap e la vista
 * satellitare a schermo intero) centrata esattamente sul punto — per il
 * badge bussola compatto, dove un'istanza MapLibre live sarebbe eccessiva
 * per ~56px di badge. Un solo GET, cacheable dal browser.
 */
export function satelliteThumbUrl(
  lat: number,
  lng: number,
  { sizePx = 160, radiusM = 220 }: { sizePx?: number; radiusM?: number } = {},
): string {
  const dLat = radiusM / METERS_PER_DEGREE_LAT;
  const dLng = dLat / Math.cos((lat * Math.PI) / 180);
  const bbox = `${lng - dLng},${lat - dLat},${lng + dLng},${lat + dLat}`;
  return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=${bbox}&bboxSR=4326&size=${sizePx},${sizePx}&format=png32&f=image`;
}
