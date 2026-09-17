/** Prossimo aggiornamento del cron: 00:00 o 12:00 UTC (src/lib/cron, GitHub Actions). */
export function nextUpdateAt(now: Date = new Date()): Date {
  const midnight = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0),
  );
  const noon = new Date(midnight.getTime() + 12 * 3600 * 1000);
  const nextMidnight = new Date(midnight.getTime() + 24 * 3600 * 1000);
  return now < noon ? noon : nextMidnight;
}

/** Es. "3h 12min" / "45min" — mai negativo, minimo "meno di 1min". */
export function formatCountdown(target: Date, now: Date = new Date()): string {
  const totalMinutes = Math.max(0, Math.round((target.getTime() - now.getTime()) / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0 && minutes === 0) return "meno di 1min";
  if (hours === 0) return `${minutes}min`;
  return `${hours}h ${minutes}min`;
}
