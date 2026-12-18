import type { Metadata } from "next";
import Link from "next/link";
import { LogoMark } from "@/components/ui/Logo";
import { DATA_LICENSE_TEXT, MODEL_HORIZONS_TEXT, SOURCE_GROUPS } from "@/lib/home/credits";
import { PRIVACY_PATH, TERMS_PATH } from "@/lib/legal/controller";

/**
 * "Fonti e licenze" (12/11/2026): l'elenco completo di chi fornisce dati e mappa, con la
 * dicitura richiesta e la licenza di ognuno. La scheda spot ne mostra solo i nomi e rimanda
 * qui; l'attribuzione sulla mappa resta completa. Tutto l'elenco viene da credits.ts: qui
 * nessuna fonte scritta a mano. Testi in italiano nel codice come "Come calcoliamo"
 * (catalogo i18n: Fase 9).
 */

export const metadata: Metadata = {
  title: "Fonti e licenze · SeaPulse",
  description: "Da chi arrivano i dati e la mappa di SeaPulse, con le diciture e le licenze di ogni fonte.",
};

export default function FontiPage() {
  return (
    <main className="min-h-dvh bg-surface text-ink">
      <div className="mx-auto max-w-2xl px-4 pt-[calc(env(safe-area-inset-top)+16px)] pb-[calc(env(safe-area-inset-bottom)+48px)]">
        <header className="mb-6 flex items-start justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2.5 text-2xl font-semibold tracking-[-0.01em]">
              <LogoMark height={22} />
              Fonti e licenze
            </h1>
            <p className="mt-1 text-sm text-ink-2">Da chi arrivano i dati e la mappa, e a quali condizioni li usiamo.</p>
          </div>
          <Link href="/" className="shrink-0 pt-1 text-sm text-accent">
            Mappa
          </Link>
        </header>

        <div className="mb-8 rounded-xl border border-line bg-card p-4 text-sm leading-relaxed text-ink-2">
          <p>
            SeaPulse usa solo dati aperti, pubblicati da enti pubblici. Li scarichiamo, li ritagliamo sulla Sardegna e li
            uniamo tra loro: i numeri che vedi sono quindi una nostra elaborazione, non il dato originale.
          </p>
          <p className="mt-2">{MODEL_HORIZONS_TEXT}</p>
        </div>

        {SOURCE_GROUPS.map((group) => (
          <section key={group.title} className="mb-8">
            <h2 className="mb-3 text-lg font-semibold">{group.title}</h2>
            <ul className="grid gap-2">
              {group.sources.map((source) => (
                <li key={source.name} className="rounded-xl border border-line bg-card p-3">
                  <h3 className="text-sm font-semibold">
                    <a href={source.url} target="_blank" rel="noopener" className="text-accent hover:underline">
                      {source.name}
                    </a>
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-ink-2">{source.use}</p>
                  <dl className="mt-2 grid gap-1 text-xs leading-snug text-ink-2">
                    <div>
                      <dt className="inline font-semibold uppercase tracking-[0.1em] text-ink-3">Dicitura </dt>
                      <dd className="inline">{source.attribution}</dd>
                    </div>
                    <div>
                      <dt className="inline font-semibold uppercase tracking-[0.1em] text-ink-3">Licenza </dt>
                      <dd className="inline">
                        <a href={source.licenseUrl} target="_blank" rel="noopener" className="underline">
                          {source.license}
                        </a>
                      </dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <p className="text-xs leading-snug text-ink-3">
          {DATA_LICENSE_TEXT} Come i dati diventano un semaforo:{" "}
          <Link href="/come-calcoliamo" className="underline">
            Come calcoliamo
          </Link>
          . Limiti delle stime:{" "}
          <Link href={TERMS_PATH} className="underline">
            Avvertenze
          </Link>
          ; dati personali:{" "}
          <Link href={PRIVACY_PATH} className="underline">
            Privacy e cookie
          </Link>
          .
        </p>
      </div>
    </main>
  );
}
