"use client";

import { useMemo, type ReactNode } from "react";
import {
  MIN_SAMPLES,
  WAVE_SOURCES,
  WIND_MODELS,
  compareBySpot,
  type ColorCounts,
  type SpotComparison,
  type WaveSource,
  type WindModel,
} from "@/lib/calibration/compare";
import type { CalibrationEntry } from "@/lib/calibration/useCalibrationLog";

/**
 * Calibrazione S2: confronto previsto/reale per spot e per modello, dalle righe del diario.
 * Solo lettura e solo informativo: semafori e soglie non cambiano.
 */

const WAVE_LABEL: Record<WaveSource, string> = {
  spot: "Allo spot (app)",
  cmems: "Copernicus, largo",
  wam: "ECMWF WAM, largo",
};
export const WIND_LABEL: Record<WindModel, string> = {
  combinato: "Usato dall'app",
  icon2i: "ICON-2I",
  iconeu: "ICON-EU",
  ecmwf: "ECMWF",
};

export function fmt(v: number | null, digits: number, signed = false): string {
  if (v === null) return "—";
  const s = v.toLocaleString("it-IT", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return signed && v > 0 ? `+${s}` : s;
}

export function ComparePanel({ entries, spotName }: { entries: CalibrationEntry[]; spotName: Map<number, string> }) {
  const summaries = useMemo(() => compareBySpot(entries), [entries]);

  if (summaries.length === 0) {
    return (
      <p className="rounded-xl border border-line bg-card p-4 text-sm text-ink-2">
        Nessuna registrazione ancora. Il confronto si riempie con le uscite: servono almeno {MIN_SAMPLES} registrazioni
        per spot prima di dire quale modello funziona meglio.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <details className="rounded-xl border border-line bg-card p-3 text-xs text-ink-2">
        <summary className="cursor-pointer text-sm font-medium text-ink">Come si legge</summary>
        <ul className="mt-2 list-disc space-y-1 pl-4">
          <li>
            <b>Scarto</b> = modello − visto, in media: positivo vuol dire che il modello esagera, negativo che sottostima.
            <b> Errore</b> = quanto sbaglia in media, senza segno.
          </li>
          <li>
            <b>Rapporto</b> = onda vista / onda al largo. Il largo non è la riva: conta che il rapporto sia{" "}
            <b>stabile</b> (dispersione bassa), non che sia 1. Un rapporto stabile è il fattore dello spot.
          </li>
          <li>
            <b>Vento</b>: quante volte il modello cade nella fascia che hai segnato; lo scarto è la distanza dalla
            fascia in nodi.
          </li>
          <li>
            Il &quot;migliore&quot; compare solo con almeno {MIN_SAMPLES} registrazioni utili. Le onde &quot;3+&quot;
            non entrano nei conti d&apos;onda. Il vento per modello c&apos;è solo nelle registrazioni dal 03/11.
          </li>
        </ul>
      </details>
      {summaries.map((s) => (
        <SpotCard
          key={s.spotId ?? "tutti"}
          s={s}
          title={s.spotId === null ? "Tutti gli spot" : (spotName.get(s.spotId) ?? `Spot ${s.spotId}`)}
        />
      ))}
    </div>
  );
}

function SpotCard({ s, title }: { s: SpotComparison; title: string }) {
  return (
    <section className="rounded-xl border border-line bg-card p-3 text-sm">
      <h3 className="mb-3 flex items-baseline justify-between gap-2">
        <span className="font-semibold">{title}</span>
        <span className="text-xs text-ink-3">
          {s.n} {s.n === 1 ? "registrazione" : "registrazioni"}
          {s.n < MIN_SAMPLES && <span className="text-risk-amber-ink"> · pochi dati</span>}
        </span>
      </h3>

      <Block title="Semafori">
        <ColorLine label="Beginner" c={s.colors.beginner} />
        <ColorLine label="Surfer" c={s.colors.surfer} />
      </Block>

      <Block
        title="Onda"
        note={s.waveOverMax > 0 ? `${s.waveOverMax} "3+" esclus${s.waveOverMax === 1 ? "a" : "e"}` : undefined}
        best={s.bestOffshore ? `più stabile al largo: ${WAVE_LABEL[s.bestOffshore].split(",")[0]}` : undefined}
      >
        <Table
          head={["", "n", "scarto m", "errore m", "rapporto", "disp."]}
          rows={WAVE_SOURCES.map((src) => {
            const w = s.wave[src];
            return [
              WAVE_LABEL[src],
              String(w.n),
              fmt(w.bias, 2, true),
              fmt(w.mae, 2),
              w.ratioMean === null ? "—" : `×${fmt(w.ratioMean, 2)}`,
              w.ratioCv === null ? "—" : `${Math.round(w.ratioCv * 100)}%`,
            ];
          })}
        />
      </Block>

      <Block title="Vento" best={s.bestWind ? `ci prende di più: ${WIND_LABEL[s.bestWind]}` : undefined}>
        <Table
          head={["", "n", "in fascia", "sopra", "sotto", "scarto kt"]}
          rows={WIND_MODELS.map((m) => {
            const w = s.wind[m];
            return [
              WIND_LABEL[m],
              String(w.n),
              w.n === 0 ? "—" : `${w.inside}`,
              String(w.above),
              String(w.below),
              fmt(w.bias, 1, true),
            ];
          })}
        />
      </Block>

      <Block title="Periodo (cronometro)">
        <p className="text-xs text-ink-2">
          {s.period.n === 0
            ? "Nessuna misura col cronometro con periodo del modello."
            : `${s.period.n} misure · scarto ${fmt(s.period.bias, 1, true)} s · errore ${fmt(s.period.mae, 1)} s`}
        </p>
      </Block>
    </section>
  );
}

export function Block({ title, note, best, children }: { title: string; note?: string; best?: string; children: ReactNode }) {
  return (
    <div className="mb-3 last:mb-0">
      <h4 className="mb-1 flex flex-wrap items-baseline gap-x-2 text-xs font-medium text-ink-2">
        {title}
        {note && <span className="font-normal text-ink-3">{note}</span>}
        {best && <span className="font-normal text-accent">{best}</span>}
      </h4>
      {children}
    </div>
  );
}

function ColorLine({ label, c }: { label: string; c: ColorCounts }) {
  return (
    <p className="text-xs text-ink-2">
      <span className="inline-block w-16 text-ink">{label}</span>
      uguale {c.uguale} · più prudente {c.modello_piu_prudente} ·{" "}
      <span className={c.modello_meno_prudente > 0 ? "font-semibold text-risk-red-ink" : undefined}>
        meno prudente {c.modello_meno_prudente}
      </span>
      {c.manca_modello > 0 && <span className="text-ink-3"> · senza dato {c.manca_modello}</span>}
    </p>
  );
}

export function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <table className="w-full table-fixed text-xs tabular-nums">
      <colgroup>
        <col className="w-[34%]" />
        <col className="w-[8%]" />
      </colgroup>
      <thead className="text-ink-3">
        <tr>
          {head.map((h, i) => (
            <th key={i} className={`pb-1 font-normal ${i === 0 ? "text-left" : "text-right"}`}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r[0]} className="border-t border-line">
            {r.map((cell, i) => (
              <td key={i} className={`py-1 ${i === 0 ? "text-left text-ink" : "text-right text-ink-2"}`}>
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
