import { describe, expect, it } from "vitest";
import { isIosUserAgent, pushAvailability, urlBase64ToUint8Array, type BrowserFacts } from "./support";

const desktopChrome: BrowserFacts = {
  hasServiceWorker: true,
  hasPushManager: true,
  hasNotification: true,
  isIos: false,
  isStandalone: false,
  permission: "default",
};

describe("pushAvailability", () => {
  it("Chrome sul computer o su Android: si possono attivare", () => {
    expect(pushAvailability(desktopChrome)).toBe("ready");
    expect(pushAvailability({ ...desktopChrome, permission: "granted" })).toBe("ready");
  });

  it("iPhone da Safari: prima va aggiunta alla schermata Home", () => {
    expect(pushAvailability({ ...desktopChrome, isIos: true, hasPushManager: false })).toBe("ios-install");
  });

  it("iPhone dall'app installata: come gli altri", () => {
    expect(pushAvailability({ ...desktopChrome, isIos: true, isStandalone: true })).toBe("ready");
  });

  it("iPhone installata ma iOS vecchio (niente PushManager): non supportato", () => {
    expect(pushAvailability({ ...desktopChrome, isIos: true, isStandalone: true, hasPushManager: false })).toBe(
      "unsupported",
    );
  });

  it("permesso negato: lo dice, non lo richiede", () => {
    expect(pushAvailability({ ...desktopChrome, permission: "denied" })).toBe("denied");
  });

  it("browser senza service worker o senza notifiche: non supportato", () => {
    expect(pushAvailability({ ...desktopChrome, hasServiceWorker: false })).toBe("unsupported");
    expect(pushAvailability({ ...desktopChrome, hasNotification: false, permission: null })).toBe("unsupported");
  });
});

describe("isIosUserAgent", () => {
  it("riconosce iPhone e iPad, anche quello che si presenta come Mac", () => {
    expect(isIosUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)", 5)).toBe(true);
    expect(isIosUserAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5)).toBe(true);
    expect(isIosUserAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0)).toBe(false);
    expect(isIosUserAgent("Mozilla/5.0 (Linux; Android 15; Pixel 9)", 5)).toBe(false);
  });
});

describe("urlBase64ToUint8Array", () => {
  it("decodifica base64url senza padding", () => {
    // "SeaPulse" in base64url senza "=" finali
    expect([...urlBase64ToUint8Array("U2VhUHVsc2U")]).toEqual([...new TextEncoder().encode("SeaPulse")]);
    // caratteri - e _ al posto di + e /
    expect([...urlBase64ToUint8Array("-_8")]).toEqual([0xfb, 0xff]);
  });
});
