/**
 * Cosa può fare questo browser con le notifiche, deciso da funzioni pure
 * (testabili senza browser). Le notifiche push arrivano su Chrome, Firefox,
 * Edge e Safari recenti; su iPhone e iPad SOLO all'app aggiunta alla
 * schermata Home (iOS 16.4+), non a Safari aperto normalmente.
 */
export type PushAvailability =
  /** Si possono attivare (o sono già attive). */
  | "ready"
  /** iPhone/iPad dal browser: prima va aggiunta alla schermata Home. */
  | "ios-install"
  /** Permesso negato: si sblocca solo dalle impostazioni, l'app non può richiederlo. */
  | "denied"
  /** Browser senza notifiche push. */
  | "unsupported";

export type BrowserFacts = {
  hasServiceWorker: boolean;
  hasPushManager: boolean;
  hasNotification: boolean;
  isIos: boolean;
  /** Aperta come app installata (schermata Home), non in una scheda del browser. */
  isStandalone: boolean;
  permission: NotificationPermission | null;
};

export function pushAvailability(f: BrowserFacts): PushAvailability {
  // su iPhone, fuori dall'app installata, PushManager non esiste: il consiglio giusto è installarla
  if (f.isIos && !f.isStandalone) return "ios-install";
  if (!f.hasServiceWorker || !f.hasPushManager || !f.hasNotification) return "unsupported";
  if (f.permission === "denied") return "denied";
  return "ready";
}

/**
 * iPhone e iPad, anche gli iPad che si presentano come Mac (iPadOS 13+:
 * "Macintosh" con lo schermo touch).
 */
export function isIosUserAgent(userAgent: string, maxTouchPoints: number): boolean {
  return /iPad|iPhone|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}

/** Chiave VAPID pubblica (base64url) nel formato che vuole `pushManager.subscribe`. */
export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
