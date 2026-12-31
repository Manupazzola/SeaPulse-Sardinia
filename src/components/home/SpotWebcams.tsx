import type { ReactNode } from "react";
import type { SpotWebcam } from "@/lib/home/useSpotWebcams";
import { Tag } from "@/components/ui/Chip";
import { t } from "@/lib/i18n/t";
import { NAV_ROW_CLASS, SheetHeader, SheetNavRow, SheetShell } from "./SheetUi";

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

/** Nella scheda: una cam = link diretto, più cam = apre l'elenco, nessuna = niente. */
export function SpotWebcamsEntry({ webcams, onOpenList }: { webcams: SpotWebcam[]; onOpenList: () => void }) {
  if (webcams.length === 0) return null;
  if (webcams.length > 1) return <SheetNavRow label={t("cams.title")} onClick={onOpenList} />;
  const [cam] = webcams;
  return (
    <div className="flex flex-col gap-1.5">
      <ExternalLink url={cam.url} className={NAV_ROW_CLASS}>
        <span className="text-small font-medium text-ink">{t("cams.title")}</span>
        <ExternalIcon />
      </ExternalLink>
      <div className="flex flex-col gap-1 px-3">
        <span className="text-caption font-medium text-ink">{cam.name}</span>
        <CamDetails cam={cam} />
        <ExternalNotice />
      </div>
    </div>
  );
}

/** Elenco delle cam di uno spot, già in ordine di distanza. */
export function WebcamsView({
  spotName,
  webcams,
  onBack,
  variant,
}: {
  spotName: string;
  webcams: SpotWebcam[];
  onBack: () => void;
  variant?: "sheet" | "panel";
}) {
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
