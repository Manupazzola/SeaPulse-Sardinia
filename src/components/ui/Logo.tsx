import { Archivo } from "next/font/google";
import { t } from "@/lib/i18n/t";

/**
 * Logo di SeaPulse dentro l'app. Geometria e colori ricopiati dai file
 * dell'autore (`COSE DA UMANO/SeaPulse logo/SVG/`, `segno-*.svg` e
 * `logo-orizzontale-*.svg`): `logo.test.ts` controlla che restino uguali.
 *
 * - L'onda prende `logo-ink` (blu notte sul chiaro, "schiuma" sullo scuro).
 * - Il punto è l'arancio del marchio, fisso: è l'unico posto dell'interfaccia
 *   dove compare (v. commento in testa a `globals.css`).
 */
export const LOGO_WAVE_PATH =
  "M16 76L84 76C84 50 72 26 52 24C38 23 28 30 24 40C30 35 40 35 45 39C52 45 52 57 43 62C36 66 27 71 16 76Z";
export const LOGO_DOT = { cx: 35, cy: 51, r: 7, fill: "#FF5A1F" } as const;
/** Ritaglio stretto attorno al segno, lo stesso del logo orizzontale. */
const MARK_VIEWBOX = { x: 14, y: 21, width: 72, height: 55 } as const;

// La scritta del logo è in Archivo 800. Serve solo nella finestra d'accesso,
// che non è il primo disegno della pagina: niente precaricamento.
const archivo = Archivo({ weight: "800", subsets: ["latin"], display: "swap", preload: false });

/** Il solo segno (onda + punto). `height` in px; la larghezza segue le proporzioni. */
export function LogoMark({ height, className = "" }: { height: number; className?: string }) {
  const { x, y, width, height: boxHeight } = MARK_VIEWBOX;
  return (
    <svg
      width={(height * width) / boxHeight}
      height={height}
      viewBox={`${x} ${y} ${width} ${boxHeight}`}
      className={`shrink-0 ${className}`}
      aria-hidden
    >
      <path d={LOGO_WAVE_PATH} className="fill-logo-ink" />
      <circle cx={LOGO_DOT.cx} cy={LOGO_DOT.cy} r={LOGO_DOT.r} fill={LOGO_DOT.fill} />
    </svg>
  );
}

/**
 * Segno + scritta, come nel logo orizzontale: la base dell'onda sta sulla linea
 * di base della scritta, il segno è alto 47/52 del corpo del testo (26 px).
 */
export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-baseline gap-1.5 ${className}`}>
      <LogoMark height={23.5} />
      <span className={`${archivo.className} text-value leading-none tracking-[-0.025em] text-logo-ink`}>
        {t("app.name")}
      </span>
    </span>
  );
}
