/**
 * Citazioni obbligatorie delle fonti dati (licenze CC BY 4.0 e dati aperti DWD:
 * uso anche commerciale ammesso, a patto di indicare la fonte).
 *  - Meteo: pipeline a dati aperti (pipeline/weather.py): ItaliaMeteo-ARPAE
 *    ICON-2I, DWD ICON-EU, ECMWF.
 *  - Mare: ancora Open-Meteo (fase 2 della migrazione: Copernicus Marine).
 */
export const DATA_CREDITS: { label: string; url: string }[] = [
  { label: "ItaliaMeteo-ARPAE", url: "https://www.agenziaitaliameteo.it/" },
  { label: "DWD", url: "https://www.dwd.de/opendata" },
  { label: "ECMWF", url: "https://www.ecmwf.int/en/forecasts/datasets/open-data" },
  { label: "Open-Meteo", url: "https://open-meteo.com/" },
];

const links = DATA_CREDITS.map((c) => `<a href="${c.url}" target="_blank" rel="noopener">${c.label}</a>`).join(", ");
export const DATA_CREDITS_HTML = `Dati meteo e mare: ${links} (CC BY 4.0)`;
