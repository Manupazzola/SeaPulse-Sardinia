/**
 * Punti di osservazione per gli errori di previsione (S5 calibrazione automatica, 05/11/2026):
 * la pipeline prevede anche qui (chiave `obs:<codice>`) e poi confronta con il misurato.
 *  - vento: METAR degli aeroporti (vento medio di 10 minuti a 10 m, nodi), da aviationweather.gov
 *    (NOAA, pubblico dominio); coordinate quelle dell'aeroporto nel servizio.
 *  - onde: boe fisse di Copernicus Marine In Situ (INSITU_MED_PHYBGCWAV_DISCRETE_MYNRT_013_035).
 *    Il 05/11/2026 l'unica boa fissa attiva vicino alla Sardegna era Bonifacio (Cerema); le boe
 *    RON di ISPRA non sono nel catalogo, le altre attorno all'isola sono boe alla deriva.
 * Un aeroporto non è uno spot: l'errore misura il modello in quella zona, non sulla spiaggia.
 */
export type ObservationStation = {
  code: string;
  name: string;
  kind: "wind" | "wave";
  lat: number;
  lng: number;
};

export const OBSERVATION_STATIONS: readonly ObservationStation[] = [
  { code: "LIEA", name: "Alghero (aeroporto)", kind: "wind", lat: 40.631, lng: 8.289 },
  { code: "LIEO", name: "Olbia (aeroporto)", kind: "wind", lat: 40.899, lng: 9.518 },
  { code: "LIEE", name: "Cagliari (aeroporto)", kind: "wind", lat: 39.243, lng: 9.06 },
  { code: "6100023", name: "Boa di Bonifacio", kind: "wave", lat: 41.41528, lng: 9.04722 },
];

export const obsKey = (code: string) => `obs:${code}`;

export function stationByCode(code: string): ObservationStation | undefined {
  return OBSERVATION_STATIONS.find((s) => s.code === code);
}
