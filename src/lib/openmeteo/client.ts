/**
 * GET verso un endpoint Open-Meteo. Lancia un errore descrittivo su risposta
 * non-ok o corpo non valido: il chiamante (cron) decide cosa fare (di norma:
 * tenere l'ultima cache buona e segnalare "dati non aggiornati da X ore"),
 * questo client non nasconde mai un fallimento dietro un valore finto.
 */
export async function openMeteoGet(
  baseUrl: string,
  params: Record<string, string | number>,
): Promise<unknown> {
  const url = new URL(baseUrl);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, String(value));
  }

  const response = await fetch(url);
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(
      `Open-Meteo ${url.pathname} ha risposto ${response.status}: ${body.slice(0, 500)}`,
    );
  }

  return response.json();
}

/**
 * Estrae un array `hourly[field]` allineato a `hourly.time`, validando che le
 * lunghezze combacino. Un elemento `null` nell'array resta `null`: è un buco
 * di dato, non uno zero.
 */
export function readHourlySeries(
  hourly: Record<string, unknown>,
  field: string,
  expectedLength: number,
): (number | null)[] {
  const series = hourly[field];
  if (!Array.isArray(series)) {
    throw new Error(`Campo hourly.${field} mancante o non valido nella risposta Open-Meteo`);
  }
  if (series.length !== expectedLength) {
    throw new Error(
      `hourly.${field} ha ${series.length} valori, attesi ${expectedLength} (uno per ogni hourly.time)`,
    );
  }
  return series.map((v) => (typeof v === "number" ? v : null));
}

export function readTimeSeries(hourly: Record<string, unknown>): string[] {
  const time = hourly.time;
  if (!Array.isArray(time) || !time.every((t) => typeof t === "string")) {
    throw new Error("Campo hourly.time mancante o non valido nella risposta Open-Meteo");
  }
  return time;
}
