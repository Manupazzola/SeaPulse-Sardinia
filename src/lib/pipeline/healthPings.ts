import type { HealthResult } from "./healthCheck";

export type Ping = { url: string; body: string; what: string };

/** Quali segnalazioni mandare a healthchecks.io: regole spiegate in scripts/forecast/healthcheck.mts. */
export function planPings(
  phase: "prima" | "dopo",
  health: HealthResult,
  urls: { main: string | null; degraded: string | null },
): Ping[] {
  const { main, degraded } = urls;
  if (!main) return [];
  if (!health.ok) return [{ url: `${main}/fail`, body: `GIRO FALLITO, dati non pubblicati\n${health.problems.join("\n")}`, what: "giro fallito" }];
  if (phase === "prima") return [];
  if (health.warnings.length === 0) {
    const pings = [{ url: main, body: "giro regolare", what: "giro regolare" }];
    return degraded ? [...pings, { url: degraded, body: "tutti i modelli presenti", what: "nessun degrado" }] : pings;
  }
  const body = `GIRO DEGRADATO, dati pubblicati ma incompleti\n${health.warnings.join("\n")}`;
  const alarm = { url: `${degraded ?? main}/fail`, body, what: "giro degradato" };
  return degraded ? [{ url: main, body, what: "giro completato" }, alarm] : [alarm];
}
