/**
 * Citazioni obbligatorie delle fonti dati (tutte CC BY 4.0, uso anche commerciale
 * ammesso a patto di indicare la fonte). Diciture lette alla fonte il 26/10/2026:
 *  - ICON-2I: pagina "Attributions & Licenses" di MeteoHub (ItaliaMeteo): attribuzione
 *    e licenza CC BY 4.0 (pipeline/weather.py).
 *  - ICON-EU: DWD, open data sotto CC BY 4.0 con Quellenvermerk; i nostri dati sono
 *    interpolati e fusi, quindi la formula per dati modificati: "Datenbasis:
 *    Deutscher Wetterdienst, eigene Bearbeitung" (formula letta in fonti secondarie,
 *    non sulla pagina DWD dei modelli).
 *  - ECMWF: open data CC BY 4.0; ECMWF non prescrive una formula precisa sulle pagine lette.
 *  - Mare: Copernicus Marine, "E.U. Copernicus Marine Service Information"
 *    (pipeline/marine.py).
 * Osservazioni per gli errori di previsione (S5, 05/11/2026; solo nel diario admin, non nel
 * sito): METAR da aviationweather.gov (NOAA, pubblico dominio) e boa Copernicus Marine In Situ
 * di Bonifacio (stessa citazione Copernicus). Se un giorno si mostrano al pubblico, citarle qui.
 */
export const DATA_CREDITS: { label: string; url: string }[] = [
  {
    label: "Agenzia ItaliaMeteo in cooperation with Arpae Emilia-Romagna Idro-Meteo-Clima Service",
    url: "https://meteohub.agenziaitaliameteo.it/app/license",
  },
  { label: "Datenbasis: Deutscher Wetterdienst, eigene Bearbeitung", url: "https://www.dwd.de/opendata" },
  { label: "ECMWF", url: "https://www.ecmwf.int/en/forecasts/datasets/open-data" },
  { label: "E.U. Copernicus Marine Service Information", url: "https://marine.copernicus.eu/" },
];

/**
 * Quale modello vale a quale distanza nel tempo: stesse fasce di pipeline/weather.py
 * (ICON-2I 0-72 h, ICON-EU 72-120 h, ECMWF 120-192 h). Il mare è sempre Copernicus.
 */
export const MODEL_HORIZONS: { range: string; model: string }[] = [
  { range: "0–3 giorni", model: "ICON-2I" },
  { range: "3–5 giorni", model: "ICON-EU" },
  { range: "5–8 giorni", model: "ECMWF" },
];
export const MODEL_HORIZONS_TEXT = `Vento e meteo: ${MODEL_HORIZONS.map((h) => `${h.range} ${h.model}`).join(", ")}. Mare: Copernicus Marine.`;

/** Licenza comune a tutte le fonti; i dati sono interpolati e fusi da noi. */
export const DATA_LICENSE_TEXT = "Licenza CC BY 4.0, dati elaborati da SeaPulse.";

const links = DATA_CREDITS.map((c) => `<a href="${c.url}" target="_blank" rel="noopener">${c.label}</a>`).join(", ");
export const DATA_CREDITS_HTML = `Dati meteo e mare: ${links} . ${DATA_LICENSE_TEXT} ${MODEL_HORIZONS_TEXT}`;
