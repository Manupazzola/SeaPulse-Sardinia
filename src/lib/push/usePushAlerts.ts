"use client";

import { useCallback, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { t } from "@/lib/i18n/t";
import { isIosUserAgent, pushAvailability, urlBase64ToUint8Array, type PushAvailability } from "./support";
import { VAPID_PUBLIC_KEY } from "./vapidPublicKey";

const SW_URL = "/sw.js";
const ICON = "/icons/icon-192.png";

export type PushAlertsState = {
  /** null finché non si sa (prima del controllo nel browser). "not-configured" = chiave VAPID non ancora messa. */
  availability: PushAvailability | "not-configured" | null;
  /** Avvisi attivi su QUESTO dispositivo per l'utente dentro adesso. */
  subscribed: boolean;
  busy: boolean;
  /** Ultima operazione non riuscita (testo per l'utente), null se nessuna. */
  error: string | null;
  enable: () => Promise<void>;
  disable: () => Promise<void>;
  /** Notifica di prova mostrata da questo dispositivo: controlla permesso e visualizzazione, non l'invio dal server. */
  test: () => Promise<void>;
};

function browserAvailability(): PushAvailability | "not-configured" {
  if (!VAPID_PUBLIC_KEY) return "not-configured";
  const nav = navigator as Navigator & { standalone?: boolean };
  return pushAvailability({
    hasServiceWorker: "serviceWorker" in navigator,
    hasPushManager: "PushManager" in window,
    hasNotification: "Notification" in window,
    isIos: isIosUserAgent(navigator.userAgent, navigator.maxTouchPoints ?? 0),
    isStandalone: window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true,
    permission: "Notification" in window ? Notification.permission : null,
  });
}

/** Iscrizione push già presente in questo browser (senza registrare il service worker se non c'è). */
async function currentSubscription(): Promise<PushSubscription | null> {
  if (!("serviceWorker" in navigator)) return null;
  const registration = await navigator.serviceWorker.getRegistration("/");
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/**
 * Da chiamare PRIMA del logout (serve ancora la sessione): toglie
 * l'iscrizione di questo dispositivo dal DB e dal browser, così chi entra
 * dopo sullo stesso telefono non riceve gli avvisi dell'account di prima.
 * Non fallisce mai: il logout va fatto comunque.
 */
export async function unregisterThisDevice(): Promise<void> {
  try {
    const sub = await currentSubscription();
    if (!sub) return;
    await createClient().rpc("unregister_push_subscription", { p_endpoint: sub.endpoint });
    await sub.unsubscribe();
  } catch {
    // niente: al peggio la pipeline la cancella quando il browser la rifiuta
  }
}

/**
 * Avvisi sui preferiti per l'utente dentro (solo registrati). Il service
 * worker si registra solo quando l'utente attiva gli avvisi: per tutti gli
 * altri l'app resta esattamente com'era.
 */
export function usePushAlerts(user: User | null): PushAlertsState {
  const userId = user?.id ?? null;
  const [availability, setAvailability] = useState<PushAlertsState["availability"]>(null);
  // con l'id dell'utente: dopo un cambio account non si mostra lo stato di prima
  const [subscribedFor, setSubscribedFor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const found = browserAvailability();
      if (cancelled) return;
      setAvailability(found);
      if (!userId || found !== "ready") return;
      // attivi qui solo se il browser è iscritto E l'iscrizione nel DB è di questo utente
      const sub = await currentSubscription().catch(() => null);
      if (!sub || cancelled) return;
      const { data } = await createClient().from("push_subscriptions").select("id").eq("endpoint", sub.endpoint).maybeSingle();
      if (!cancelled && data) setSubscribedFor(userId);
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const enable = useCallback(async () => {
    if (!userId) return;
    setBusy(true);
    setError(null);
    try {
      // per primo, dentro il tocco: Safari su iPhone chiede il permesso solo se nasce da un gesto
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setAvailability(browserAvailability());
        return;
      }
      await navigator.serviceWorker.register(SW_URL, { scope: "/", updateViaCache: "none" });
      const registration = await navigator.serviceWorker.ready;
      const options = { userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) };
      let sub: PushSubscription;
      try {
        sub = (await registration.pushManager.getSubscription()) ?? (await registration.pushManager.subscribe(options));
      } catch {
        // iscrizione rimasta con una chiave vecchia: si rifà da capo
        await (await registration.pushManager.getSubscription())?.unsubscribe();
        sub = await registration.pushManager.subscribe(options);
      }
      const keys = sub.toJSON().keys ?? {};
      if (!keys.p256dh || !keys.auth) throw new Error("chiavi mancanti");
      const { error: rpcError } = await createClient().rpc("register_push_subscription", {
        p_endpoint: sub.endpoint,
        p_p256dh: keys.p256dh,
        p_auth: keys.auth,
      });
      if (rpcError) throw rpcError;
      setSubscribedFor(userId);
    } catch {
      setError(t("alerts.error"));
    } finally {
      setBusy(false);
    }
  }, [userId]);

  const disable = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const sub = await currentSubscription();
      if (sub) {
        const { error: rpcError } = await createClient().rpc("unregister_push_subscription", { p_endpoint: sub.endpoint });
        if (rpcError) throw rpcError;
        await sub.unsubscribe();
      }
      setSubscribedFor(null);
    } catch {
      setError(t("alerts.error.disable"));
    } finally {
      setBusy(false);
    }
  }, []);

  const test = useCallback(async () => {
    setError(null);
    try {
      const registration = await navigator.serviceWorker.ready;
      await registration.showNotification(t("alerts.test.title"), {
        body: t("alerts.test.body"),
        icon: ICON,
        tag: "test",
      });
    } catch {
      setError(t("alerts.error.test"));
    }
  }, []);

  return {
    availability,
    subscribed: userId !== null && subscribedFor === userId,
    busy,
    error,
    enable,
    disable,
    test,
  };
}
