/** Inizio dell'ora UTC corrente (i dati in cache sono su timestamp orari esatti). */
export function currentHourStart(now: Date = new Date()): Date {
  const d = new Date(now);
  d.setUTCMinutes(0, 0, 0);
  return d;
}

/** Ora corrispondente a `offset` ore da adesso (0-72, come lo slider della HOME). */
export function hourOffsetToDate(offset: number, now: Date = new Date()): Date {
  const d = currentHourStart(now);
  d.setUTCHours(d.getUTCHours() + offset);
  return d;
}

export function hourOffsetToTimestamp(offset: number, now: Date = new Date()): string {
  return hourOffsetToDate(offset, now).toISOString();
}

/** Etichetta breve per lo slider, es. "Oggi 14:00" / "Dom 08:00". */
export function formatHourLabel(offset: number, now: Date = new Date()): string {
  const date = hourOffsetToDate(offset, now);
  const isToday = date.getUTCDate() === currentHourStart(now).getUTCDate();
  const weekday = isToday ? "Oggi" : date.toLocaleDateString("it-IT", { weekday: "short" });
  const time = date.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
  return `${weekday} ${time}`;
}
