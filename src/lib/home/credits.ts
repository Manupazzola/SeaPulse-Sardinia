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
export const DATA_CREDITS: { label: string; short: string; url: string }[] = [
  {
    label: "Agenzia ItaliaMeteo in cooperation with Arpae Emilia-Romagna Idro-Meteo-Clima Service",
    short: "ItaliaMeteo–Arpae",
    url: "https://meteohub.agenziaitaliameteo.it/app/license",
  },
  {
    label: "Datenbasis: Deutscher Wetterdienst, eigene Bearbeitung",
    short: "DWD",
    url: "https://www.dwd.de/opendata",
  },
  { label: "ECMWF", short: "ECMWF", url: "https://www.ecmwf.int/en/forecasts/datasets/open-data" },
  { label: "E.U. Copernicus Marine Service Information", short: "Copernicus Marine", url: "https://marine.copernicus.eu/" },
];

/**
 * Forma corta per la scheda spot (12/11/2026): solo i nomi, con accanto il link alla pagina
 * /fonti. Le diciture complete richieste dalle licenze restano sempre a schermo
 * nell'attribuzione della mappa (DATA_CREDITS_HTML) e nella pagina /fonti.
 */
export const DATA_CREDITS_SHORT = DATA_CREDITS.map((c) => c.short).join(", ");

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

/** Pagina pubblica con l'elenco completo (src/app/fonti/page.tsx). */
export const SOURCES_PATH = "/fonti";

export type SourceCredit = {
  name: string;
  /** A cosa serve in SeaPulse. */
  use: string;
  /** Dicitura da citare, così com'è richiesta dalla fonte. */
  attribution: string;
  license: string;
  licenseUrl: string;
  url: string;
};

const CC_BY_4 = "https://creativecommons.org/licenses/by/4.0/deed.it";

/**
 * Elenco completo delle fonti, dati e mappa, per la pagina /fonti. Le licenze dei dati meteo
 * sono quelle lette alla fonte il 26/10/2026 (testata di questo file); l'ortofoto il 12/11/2026
 * (basemap.ts). Le diciture dei dati sono le stesse di DATA_CREDITS (test in credits.test.ts).
 */
export const SOURCE_GROUPS: { title: string; sources: SourceCredit[] }[] = [
  {
    title: "Vento e meteo",
    sources: [
      {
        name: "ICON-2I",
        use: `Vento, nuvole, pioggia e temporali per ${MODEL_HORIZONS[0].range}.`,
        attribution: DATA_CREDITS[0].label,
        license: "CC BY 4.0",
        licenseUrl: DATA_CREDITS[0].url,
        url: "https://meteohub.agenziaitaliameteo.it/",
      },
      {
        name: "ICON-EU",
        use: `Vento e meteo per ${MODEL_HORIZONS[1].range}.`,
        attribution: DATA_CREDITS[1].label,
        license: "CC BY 4.0",
        licenseUrl: CC_BY_4,
        url: DATA_CREDITS[1].url,
      },
      {
        name: "ECMWF, dati aperti",
        use: `Vento e meteo per ${MODEL_HORIZONS[2].range}; onde del modello WAM per il confronto tra modelli.`,
        attribution: DATA_CREDITS[2].label,
        license: "CC BY 4.0",
        licenseUrl: CC_BY_4,
        url: DATA_CREDITS[2].url,
      },
    ],
  },
  {
    title: "Mare",
    sources: [
      {
        name: "Copernicus Marine",
        use: "Altezza, direzione e periodo delle onde, mare di vento, temperatura dell'acqua.",
        attribution: DATA_CREDITS[3].label,
        license: "Licenza del Copernicus Marine Service",
        licenseUrl: "https://marine.copernicus.eu/user-corner/service-commitments-and-licence",
        url: DATA_CREDITS[3].url,
      },
    ],
  },
  {
    title: "Mappa",
    sources: [
      {
        name: "Sentinel-2",
        use: "Foto satellitare di base, a tutti gli zoom.",
        attribution: "Contains modified Copernicus Sentinel data 2025-2026",
        license: "Nota legale sui dati Sentinel",
        licenseUrl: "https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice",
        url: "https://sentinels.copernicus.eu/",
      },
      {
        name: "Ortofoto costa 2022",
        use: "Foto aerea della costa da vicino, ritagliata e ricompressa.",
        attribution: "Ortofoto costa 2022 © Regione Autonoma della Sardegna",
        license: "CC BY 4.0",
        licenseUrl: CC_BY_4,
        url: "https://www.sardegnageoportale.it/",
      },
      {
        name: "OpenStreetMap",
        use: "Nomi di città, paesi e mari; linea di costa attorno alla Sardegna; strade per i tempi di guida, calcolati da noi con Valhalla.",
        attribution: "© OpenStreetMap contributors",
        license: "ODbL",
        licenseUrl: "https://www.openstreetmap.org/copyright",
        url: "https://www.openstreetmap.org/",
      },
      {
        name: "OpenFreeMap",
        use: "Servizio che distribuisce le etichette della mappa.",
        attribution: "OpenFreeMap © OpenMapTiles",
        license: "Condizioni di OpenFreeMap",
        licenseUrl: "https://openfreemap.org/",
        url: "https://openfreemap.org/",
      },
      {
        name: "Natural Earth",
        use: "Sagome delle terre lontano dalla Sardegna.",
        attribution: "Made with Natural Earth",
        license: "Pubblico dominio",
        licenseUrl: "https://www.naturalearthdata.com/about/terms-of-use/",
        url: "https://www.naturalearthdata.com/",
      },
    ],
  },
];
