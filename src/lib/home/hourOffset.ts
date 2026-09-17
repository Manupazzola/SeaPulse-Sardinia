/** Inizio dell'ora UTC corrente (i dati in cache sono su timestamp orari esatti). */
export function currentHourStart(now: Date = new Date()): Date {
  const d = new Date(now);
  d.setUTCMinutes(0, 0, 0);
  return d;
}

/**
 * Ora corrispondente a `offset` ore da adesso (0-72, come lo slider della HOME).
 * Aritmetica in millisecondi, non `setUTCHours(h+offset)`: quel setter TRONCA
 * la parte frazionaria (8.25 diventa 8), il che romperebbe silenziosamente gli
 * offset frazionari usati da bestWindow.ts (buffer di 15min = 0,25h).
 */
export function hourOffsetToDate(offset: number, now: Date = new Date()): Date {
  return new Date(currentHourStart(now).getTime() + offset * 3600_000);
}

export function hourOffsetToTimestamp(offset: number, now: Date = new Date()): string {
  return hourOffsetToDate(offset, now).toISOString();
}

/** Solo il giorno, es. "Oggi" / "ven 18" — per i separatori di giornata. */
export function formatDayLabel(offset: number, now: Date = new Date()): string {
  const date = hourOffsetToDate(offset, now);
  if (date.getUTCDate() === currentHourStart(now).getUTCDate()) return "Oggi";
  const weekday = date.toLocaleDateString("it-IT", { weekday: "short", timeZone: "UTC" });
  return `${weekday} ${date.getUTCDate()}`;
}

/** Solo l'orario, es. "14:00" — usato dove il giorno è già nell'intestazione. */
export function formatTimeLabel(offset: number, now: Date = new Date()): string {
  return hourOffsetToDate(offset, now).toLocaleTimeString("it-IT", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
}

/** Etichetta breve per lo slider, es. "Oggi 14:00" / "Dom 08:00". */
export function formatHourLabel(offset: number, now: Date = new Date()): string {
  const date = hourOffsetToDate(offset, now);
  const isToday = date.getUTCDate() === currentHourStart(now).getUTCDate();
  // timeZone: "UTC" anche qui, non solo sull'orario sotto: senza, il giorno
  // della settimana viene calcolato nel fuso locale della macchina, che può
  // discordare dalla data UTC mostrata (visto con finestre che attraversano
  // la mezzanotte, es. "sab 22:15 – sab 10:45" invece di "sab 22:15 – dom 10:45").
  const weekday = isToday ? "Oggi" : date.toLocaleDateString("it-IT", { weekday: "short", timeZone: "UTC" });
  const time = date.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
  return `${weekday} ${time}`;
}
