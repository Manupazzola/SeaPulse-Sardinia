import type { ReactNode } from "react";
import Link from "next/link";
import { LogoMark } from "@/components/ui/Logo";
import { LEGAL_UPDATED_AT, PRIVACY_PATH, TERMS_PATH } from "@/lib/legal/controller";

/**
 * Impaginazione comune di `/privacy` e `/avvertenze` (18/12/2026), sullo stesso
 * stampo di `/fonti`. Testi in italiano nel codice come "Fonti" e "Come
 * calcoliamo" (catalogo i18n: Fase 9; i testi legali andranno tradotti da chi
 * li può rileggere, non a macchina).
 */

export function LegalPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <main className="min-h-dvh bg-surface text-ink">
      <div className="mx-auto max-w-2xl px-4 pt-[calc(env(safe-area-inset-top)+16px)] pb-[calc(env(safe-area-inset-bottom)+48px)]">
        <header className="mb-6 flex items-start justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2.5 text-2xl font-semibold tracking-[-0.01em]">
              <LogoMark height={22} />
              {title}
            </h1>
            <p className="mt-1 text-sm text-ink-2">{intro}</p>
            <p className="mt-1 text-xs text-ink-3">Ultimo aggiornamento: {LEGAL_UPDATED_AT}</p>
          </div>
          <Link href="/" className="shrink-0 pt-1 text-sm text-accent">
            Mappa
          </Link>
        </header>

        {children}

        <nav className="mt-10 flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-4 text-xs text-ink-3">
          <Link href={TERMS_PATH} className="underline">
            Avvertenze e condizioni d&apos;uso
          </Link>
          <Link href={PRIVACY_PATH} className="underline">
            Privacy e cookie
          </Link>
          <Link href="/fonti" className="underline">
            Fonti e licenze
          </Link>
          <Link href="/come-calcoliamo" className="underline">
            Come calcoliamo
          </Link>
        </nav>
      </div>
    </main>
  );
}

export function LegalSection({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="mb-8 scroll-mt-4">
      <h2 className="mb-3 text-lg font-semibold">{title}</h2>
      <div className="grid gap-2 text-sm leading-relaxed text-ink-2">{children}</div>
    </section>
  );
}

/** Riquadro per una voce del trattamento: cosa, perché, base giuridica, per quanto. */
export function DataItem({
  title,
  what,
  why,
  basis,
  retention,
}: {
  title: string;
  what: ReactNode;
  why: ReactNode;
  basis: ReactNode;
  retention: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-line bg-card p-3">
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      <dl className="mt-2 grid gap-1.5 text-sm leading-snug text-ink-2">
        <Row label="Cosa">{what}</Row>
        <Row label="Perché">{why}</Row>
        <Row label="Base giuridica">{basis}</Row>
        <Row label="Per quanto">{retention}</Row>
      </dl>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="inline text-xs font-semibold uppercase tracking-[0.1em] text-ink-3">{label} </dt>
      <dd className="inline">{children}</dd>
    </div>
  );
}

export function Callout({ children }: { children: ReactNode }) {
  return <div className="mb-8 rounded-xl border border-line bg-card p-4 text-sm leading-relaxed text-ink-2">{children}</div>;
}
