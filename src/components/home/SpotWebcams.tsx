import type { ReactNode } from "react";
import type { SpotWebcam } from "@/lib/home/useSpotWebcams";
import { isFeatureUnlocked } from "@/lib/home/featureGates";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Tag } from "@/components/ui/Chip";
import { LockIcon, lockLabel } from "@/components/ui/SoftLock";
import { t } from "@/lib/i18n/t";
import { SheetHeader, SheetShell } from "./SheetUi";

/**
 * "Cam nelle vicinanze": SOLO link alla pagina del gestore, in una nuova scheda. Mai
 * iframe, immagini o video di terzi, e nessuna pubblicità nostra attorno. Etichette
 * neutre: verde, giallo e rosso restano ai semafori.
 */
function ExternalLink({ url, className, children }: { url: string; className: string; children: ReactNode }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
      <span className="sr-only"> ({t("cams.newTab")})</span>
    </a>
  );
}

function ExternalIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden className="shrink-0 text-ink-3">
      <path
        d="M9.5 3H13v3.5M13 3 7.5 8.5M11.5 9.5V13H3V4.5h3.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CamDetails({ cam }: { cam: SpotWebcam }) {
  return (
    <>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-ink-2">
        <span>{t("cams.owner", { owner: cam.owner })}</span>
        <span className="tabular">{t("cams.distance", { km: cam.distanceKm })}</span>
        <Tag>{t(cam.direct ? "cams.direct" : "cams.indicative")}</Tag>
      </span>
      <span className="block text-caption leading-snug text-ink-2">{cam.seaNote}</span>
      {!cam.direct && <span className="block text-caption leading-snug text-ink-3">{t("cams.indicativeNote")}</span>}
    </>
  );
}

const ExternalNotice = () => <p className="text-label leading-snug text-ink-3">{t("cams.external")}</p>;

/** Una webcam da scrivania: obiettivo tondo su un piedino. */
function WebcamIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
      <g stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="10" cy="8" r="6" />
        <circle cx="10" cy="8" r="2.25" />
        <path d="M10 14v3M6.5 17.5h7" />
      </g>
    </svg>
  );
}

/**
 * Tasto quadrato in cima alla scheda, accanto alla stella; senza cam non c'è. Apre sempre
 * l'elenco, anche con una cam sola: proprietario, distanza e "non inquadra questo spot" si
 * leggono prima di uscire da SeaPulse. L'ospite lo vede con un lucchetto: si apre il
 * messaggio di `WebcamsView`, non subito il login.
 */
export function SpotWebcamsButton({
  webcams,
  loggedIn,
  onOpen,
}: {
  webcams: SpotWebcam[];
  loggedIn: boolean;
  onOpen: () => void;
}) {
  if (webcams.length === 0) return null;
  const locked = !isFeatureUnlocked("webcams", loggedIn);
  const label = locked ? lockLabel("webcams") : t("cams.title");
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={label}
      title={label}
      className="relative mr-1.5 flex h-12 w-12 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl border border-line-strong bg-card text-accent transition-colors hover:border-accent hover:bg-card-2"
    >
      <WebcamIcon />
      {locked && (
        <span
          aria-hidden
          className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-line-strong bg-panel text-accent"
        >
          <LockIcon size={11} />
        </span>
      )}
      <span className="text-micro font-semibold leading-none text-ink-2">{t("cams.short")}</span>
    </button>
  );
}

/**
 * Elenco delle cam di uno spot, già in ordine di distanza. All'ospite dice solo quante sono
 * (featureGates.ts); appena accede, al posto del messaggio compare l'elenco. Le pagine dei
 * gestori sono pubbliche: si chiude la nostra selezione, mai presentarle come "esclusive".
 */
export function WebcamsView({
  spotName,
  webcams,
  loggedIn,
  onLoginRequest,
  onBack,
  variant,
}: {
  spotName: string;
  webcams: SpotWebcam[];
  loggedIn: boolean;
  onLoginRequest: () => void;
  onBack: () => void;
  variant?: "sheet" | "panel";
}) {
  if (!isFeatureUnlocked("webcams", loggedIn)) {
    return (
      <SheetShell variant={variant}>
        <SheetHeader title={spotName} subtitle={t("cams.title")} onBack={onBack} />
        <div className="px-4 pb-4">
          <Card className="flex flex-col gap-3">
            <p className="flex items-start gap-2.5 text-body text-ink-2">
              <span aria-hidden className="mt-0.5 shrink-0 text-accent">
                <LockIcon size={18} />
              </span>
              {webcams.length === 1 ? t("lock.webcams.one") : t("lock.webcams.many", { count: webcams.length })}
            </p>
            <div className="flex flex-col gap-1">
              <Button block onClick={onLoginRequest}>
                {t("lock.cta")}
              </Button>
              <Button block variant="quiet" onClick={onBack}>
                {t("lock.notNow")}
              </Button>
            </div>
          </Card>
        </div>
      </SheetShell>
    );
  }
  return (
    <SheetShell variant={variant}>
      <SheetHeader title={spotName} subtitle={t("cams.title")} onBack={onBack} />
      <div className="flex flex-col gap-3 px-4 pb-4">
        <ul className="flex flex-col gap-2">
          {webcams.map((cam) => (
            <li key={cam.url}>
              <ExternalLink
                url={cam.url}
                className="flex min-h-11 flex-col gap-1.5 rounded-xl border border-line bg-card/70 px-3 py-2.5 transition-colors hover:border-line-strong hover:bg-card-2"
              >
                <span className="flex items-start justify-between gap-2 text-small font-medium text-ink">
                  {cam.name}
                  <ExternalIcon />
                </span>
                <CamDetails cam={cam} />
              </ExternalLink>
            </li>
          ))}
        </ul>
        <ExternalNotice />
      </div>
    </SheetShell>
  );
}
