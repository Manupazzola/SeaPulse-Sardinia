"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useAuth } from "@/lib/home/useAuth";
import { APP_TIME_ZONE } from "@/lib/home/hourOffset";
import type { RiskColor } from "@/lib/supabase/enums";
import {
  MAX_HOURS_BACK,
  NOTE_MAX_CHARS,
  PERIOD_BANDS,
  RISK_COLORS,
  SEA_QUALITY,
  WAVE_OVER_MAX,
  WAVE_STEPS_M,
  WIND_BANDS,
  WIND_RELATIVE,
  bandForPeriod,
  compareColors,
  formatWave,
  missingFields,
  PENDING_ENTRY_KEY,
  entryDayOptions,
  entryTime,
  type EntryDay,
  nearestSpot,
  parsePending,
  pendingHoursLeft,
  periodFromCrests,
  serializePending,
  toInsert,
  toClockValue,
  toLocalInputValue,
  type CalibrationDraft,
  type PendingEntry,
  type WaveChoice,
} from "@/lib/calibration/calibration";
import { useCalibrationLog, type CalibrationEntry } from "@/lib/calibration/useCalibrationLog";
import { ComparePanel } from "./ComparePanel";
import { ReviewsPanel } from "./ReviewsPanel";
import { StationsPanel } from "./StationsPanel";

/**
 * Diario di calibrazione (solo admin): sul posto, in 60 secondi, spot + ora + onda e
 * vento percepiti + il colore che darebbe l'istruttore. Il DB fotografa il modello alla
 * stessa ora (trigger in 0021_calibration_log.sql, altezze per modello da 0022, vento per
 * modello da 0023); la scheda "Confronto" (S2) riassume tutte le righe per spot e modello. La posizione GPS serve solo a
 * proporre lo spot più vicino: non si salva.
 */

const RISK_VAR: Record<RiskColor, string> = {
  verde: "var(--color-risk-green)",
  giallo: "var(--color-risk-amber)",
  rosso: "var(--color-risk-red)",
};
const RISK_LABEL: Record<RiskColor, string> = { verde: "Verde", giallo: "Giallo", rosso: "Rosso" };

/** Registrazioni mostrate nella lista sotto il modulo (il confronto le usa tutte). */
const RECENT_SHOWN = 20;

/** Oltre questa distanza lo spot proposto dal GPS è segnalato come lontano. */
const FAR_SPOT_KM = 2;

function emptyDraft(spotId: number | null): CalibrationDraft {
  return {
    spotId,
    observedAt: new Date(),
    wave: null,
    period: null,
    periodS: null,
    wind: null,
    windRelative: null,
    seaQuality: null,
    colorBeginner: null,
    colorSurfer: null,
    note: "",
  };
}

/** Memoria locale: può mancare (navigazione privata, dati cancellati), mai bloccare il modulo. */
function readPending(): PendingEntry | null {
  try {
    return parsePending(window.localStorage.getItem(PENDING_ENTRY_KEY));
  } catch {
    return null;
  }
}
function writePending(p: PendingEntry | null) {
  try {
    if (p) window.localStorage.setItem(PENDING_ENTRY_KEY, serializePending(p));
    else window.localStorage.removeItem(PENDING_ENTRY_KEY);
  } catch {
    // senza memoria locale l'ingresso resta solo nel modulo aperto
  }
}

const timeFmt = new Intl.DateTimeFormat("it-IT", {
  timeZone: APP_TIME_ZONE,
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

export default function DiarioCalibrazionePage() {
  const { user, loading } = useAuth();
  const log = useCalibrationLog(user);

  return (
    <main className="min-h-dvh bg-surface text-ink">
      <div className="mx-auto max-w-md px-4 pt-[calc(env(safe-area-inset-top)+16px)] pb-[calc(env(safe-area-inset-bottom)+32px)]">
        <header className="mb-4 flex items-center justify-between">
          <h1 className="text-lg font-semibold">Diario di calibrazione</h1>
          <Link href="/" className="text-sm text-accent">
            Mappa
          </Link>
        </header>

        {loading || (user && log.isAdmin === null) ? (
          <p className="text-sm text-ink-3">Carico…</p>
        ) : !user ? (
          <Notice>
            Serve l&apos;accesso. Entra dalla <Link href="/" className="text-accent underline">mappa</Link> e torna qui.
          </Notice>
        ) : !log.isAdmin ? (
          <Notice>Questo account non è abilitato al diario di calibrazione.</Notice>
        ) : (
          <AdminArea log={log} />
        )}
      </div>
    </main>
  );
}

/**
 * Quattro schede: "Registra" (S1), "Confronto" (S2), "Recensioni" (S3, recensioni ✓ sul posto
 * degli utenti, tenute separate dal diario) e "Stazioni" (S5, errori della previsione contro
 * METAR e boe, dalla pipeline). Il modulo resta montato per non perdere la bozza.
 */
function AdminArea({ log }: { log: ReturnType<typeof useCalibrationLog> }) {
  const [tab, setTab] = useState<"registra" | "confronto" | "recensioni" | "stazioni">("registra");
  const spotName = useMemo(() => new Map(log.spots.map((s) => [s.id, s.name])), [log.spots]);
  return (
    <>
      <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4" role="tablist">
        <Chip active={tab === "registra"} onClick={() => setTab("registra")}>
          Registra
        </Chip>
        <Chip active={tab === "confronto"} onClick={() => setTab("confronto")}>
          Confronto
        </Chip>
        <Chip active={tab === "recensioni"} onClick={() => setTab("recensioni")}>
          Recensioni
        </Chip>
        <Chip active={tab === "stazioni"} onClick={() => setTab("stazioni")}>
          Stazioni
        </Chip>
      </div>
      <div hidden={tab !== "registra"}>
        <AdminForm log={log} />
      </div>
      {tab === "confronto" && <ComparePanel entries={log.entries} spotName={spotName} />}
      {tab === "recensioni" && <ReviewsPanel spotName={spotName} />}
      {tab === "stazioni" && <StationsPanel />}
    </>
  );
}

function AdminForm({ log }: { log: ReturnType<typeof useCalibrationLog> }) {
  // Il modulo si monta solo nel browser (dopo il controllo dell'accesso): la memoria
  // locale si può leggere già qui, senza differenze col render del server.
  const [initial] = useState(() => {
    const p = readPending();
    const expired = p !== null && pendingHoursLeft(p) === 0;
    return { pending: expired ? null : p, expired };
  });
  const [draft, setDraft] = useState<CalibrationDraft>(() =>
    initial.pending
      ? { ...emptyDraft(initial.pending.spotId), observedAt: initial.pending.observedAt }
      : emptyDraft(null),
  );
  const [geo, setGeo] = useState<"idle" | "cerco" | "ok" | "no">("idle");
  const [nearestKm, setNearestKm] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<CalibrationEntry | null>(null);
  const [triedSave, setTriedSave] = useState(false);
  // Tocchi "Cresta" (ms): il periodo è la media degli intervalli
  const [crests, setCrests] = useState<number[]>([]);
  // Ingresso segnato sul posto, da completare dopo (solo su questo telefono)
  const [pending, setPending] = useState<PendingEntry | null>(initial.pending);
  const [pendingExpired, setPendingExpired] = useState(initial.expired);

  const onCrest = () => {
    const next = [...crests, performance.now()];
    setCrests(next);
    const s = periodFromCrests(next);
    setDraft((d) => ({ ...d, periodS: s, period: s !== null ? bandForPeriod(s) : d.period }));
  };
  const resetCrests = () => {
    setCrests([]);
    setDraft((d) => ({ ...d, periodS: null, period: null }));
  };

  const set = <K extends keyof CalibrationDraft>(k: K, v: CalibrationDraft[K]) =>
    setDraft((d) => ({ ...d, [k]: v }));

  // La posizione serve solo a scegliere lo spot: non va né nel DB né nei log.
  const onPosition = (pos: GeolocationPosition) => {
    const best = nearestSpot(log.spots, { lat: pos.coords.latitude, lng: pos.coords.longitude });
    if (best) {
      setDraft((d) => ({ ...d, spotId: best.spot.id }));
      setNearestKm(best.km);
    }
    setGeo("ok");
  };
  const askPosition = () =>
    navigator.geolocation.getCurrentPosition(onPosition, () => setGeo("no"), {
      enableHighAccuracy: true,
      timeout: 10000,
    });

  const locate = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeo("no");
      return;
    }
    setGeo("cerco");
    askPosition();
  };

  // Appena arrivano gli spot si prova col GPS: sul posto è il caso normale.
  // Con un ingresso segnato spot e ora sono già scelti: il GPS non si chiede (a casa
  // proporrebbe lo spot sbagliato).
  const autoLocated = useRef(initial.pending !== null);
  useEffect(() => {
    if (initial.expired) writePending(null);
  }, [initial.expired]);

  const markEntry = (at: Date) => {
    if (draft.spotId === null) return;
    const p = { spotId: draft.spotId, observedAt: at };
    writePending(p);
    setPending(p);
    setPendingExpired(false);
    set("observedAt", p.observedAt);
  };
  const cancelPending = () => {
    writePending(null);
    setPending(null);
  };
  const spotsReady = log.spots.length > 0;
  useEffect(() => {
    if (!spotsReady || autoLocated.current) return;
    autoLocated.current = true;
    if (typeof navigator !== "undefined" && navigator.geolocation) askPosition();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al primo caricamento degli spot
  }, [spotsReady]);

  const missing = missingFields(draft);
  const spotName = useMemo(() => new Map(log.spots.map((s) => [s.id, s.name])), [log.spots]);

  const onSave = async () => {
    setTriedSave(true);
    const row = toInsert(draft);
    if (!row) return;
    setSaving(true);
    const saved = await log.save(row);
    setSaving(false);
    if (saved) {
      if (pending) cancelPending();
      setLastSaved(saved);
      setTriedSave(false);
      // Stesso spot: spesso si registra di nuovo poco dopo
      setDraft(emptyDraft(draft.spotId));
      setCrests([]);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <div className="space-y-5">
      {lastSaved && (
        <div className="rounded-xl border border-risk-green/40 bg-risk-green/10 p-3 text-sm">
          <p className="mb-2 font-medium">Salvato · {spotName.get(lastSaved.spot_id) ?? "spot"}</p>
          <Comparison entry={lastSaved} />
        </div>
      )}

      <PendingBanner
        pending={pending}
        expired={pendingExpired}
        spotName={spotName}
        canMark={draft.spotId !== null}
        onMark={markEntry}
        onCancel={cancelPending}
      />

      <Section title="Spot">
        <select
          className="w-full rounded-lg border border-line bg-card px-3 py-3 text-base"
          value={draft.spotId ?? ""}
          onChange={(e) => {
            set("spotId", e.target.value === "" ? null : Number(e.target.value));
            setNearestKm(null);
          }}
        >
          <option value="">Scegli lo spot…</option>
          {log.spots.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <div className="mt-2 flex items-center justify-between text-xs text-ink-3">
          <span>
            {geo === "cerco" && "Cerco la posizione…"}
            {geo === "no" && "Posizione non disponibile: scegli a mano."}
            {geo === "ok" && nearestKm !== null && (
              <span className={nearestKm > FAR_SPOT_KM ? "text-risk-amber-ink" : undefined}>
                Spot più vicino, a {nearestKm.toLocaleString("it-IT", { maximumFractionDigits: 1 })} km
                {nearestKm > FAR_SPOT_KM && ": controlla che sia quello giusto"}
              </span>
            )}
          </span>
          <button type="button" onClick={locate} className="text-accent">
            Usa GPS
          </button>
        </div>
      </Section>

      <Section title="Ora">
        <div className="flex gap-2">
          <input
            type="datetime-local"
            className="min-w-0 flex-1 rounded-lg border border-line bg-card px-3 py-2 text-base"
            value={toLocalInputValue(draft.observedAt)}
            onChange={(e) => {
              const d = new Date(e.target.value);
              if (!Number.isNaN(d.getTime())) set("observedAt", d);
            }}
          />
          <Chip active={false} onClick={() => set("observedAt", new Date())}>
            Adesso
          </Chip>
        </div>
      </Section>

      <Section title="Onda percepita (m)" required>
        <div className="grid grid-cols-5 gap-2">
          {[...WAVE_STEPS_M, WAVE_OVER_MAX].map((w) => (
            <Chip key={String(w)} active={draft.wave === w} onClick={() => set("wave", w as WaveChoice)}>
              {w === WAVE_OVER_MAX ? "3+" : w.toLocaleString("it-IT")}
            </Chip>
          ))}
        </div>
      </Section>

      <Section title="Periodo">
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-line bg-card p-2">
          <p className="min-w-0 flex-1 text-sm text-ink-2" aria-live="polite">
            {crests.length === 0 && "Tocca Cresta a ogni cresta che passa un punto fisso (boa, scoglio)."}
            {crests.length === 1 && "Prima cresta segnata, continua…"}
            {crests.length >= 2 &&
              (draft.periodS !== null ? (
                <>
                  <span className="text-xl font-semibold text-ink tabular-nums">
                    {draft.periodS.toLocaleString("it-IT", { minimumFractionDigits: 1 })} s
                  </span>{" "}
                  · {crests.length} creste
                </>
              ) : (
                <span className="text-risk-amber-ink">Tempi strani (doppio tocco o cresta persa): azzera e riprova.</span>
              ))}
          </p>
          {crests.length > 0 && (
            <button type="button" onClick={resetCrests} className="min-h-11 px-2 text-sm text-ink-3">
              Azzera
            </button>
          )}
          <button
            type="button"
            onClick={onCrest}
            className="min-h-14 min-w-24 rounded-lg bg-accent px-4 text-base font-semibold text-on-accent active:scale-95"
          >
            Cresta
          </button>
        </div>
        <p className="mb-2 text-xs text-ink-3">Bastano 11 creste: il tempo si divide per 10 da solo. Oppure scegli la fascia.</p>
        <div className="grid grid-cols-2 gap-2">
          {PERIOD_BANDS.map((p) => (
            <Chip
              key={p.code}
              active={draft.period === p.code}
              onClick={() => {
                // A mano vale la fascia: la misura del cronometro si scarta
                setCrests([]);
                setDraft((d) => ({ ...d, periodS: null, period: toggle(d.period, p.code) }));
              }}
            >
              {p.label}
            </Chip>
          ))}
        </div>
      </Section>

      <Section title="Vento percepito (nodi)" required>
        <div className="grid grid-cols-3 gap-2">
          {WIND_BANDS.map((w) => (
            <Chip key={w} active={draft.wind === w} onClick={() => set("wind", w)}>
              {w}
            </Chip>
          ))}
        </div>
        <p className="mt-3 mb-2 text-xs text-ink-3">Direzione rispetto alla costa</p>
        <div className="grid grid-cols-3 gap-2">
          {WIND_RELATIVE.map((r) => (
            <Chip
              key={r.code}
              active={draft.windRelative === r.code}
              onClick={() => set("windRelative", toggle(draft.windRelative, r.code))}
            >
              {r.label}
            </Chip>
          ))}
        </div>
      </Section>

      <Section title="Qualità del mare">
        <div className="grid grid-cols-2 gap-2">
          {SEA_QUALITY.map((q) => (
            <Chip key={q.code} active={draft.seaQuality === q.code} onClick={() => set("seaQuality", toggle(draft.seaQuality, q.code))}>
              {q.label}
            </Chip>
          ))}
        </div>
      </Section>

      <Section title="Il tuo colore" required>
        <ColorRow label="Beginner" value={draft.colorBeginner} onChange={(c) => set("colorBeginner", c)} />
        <div className="h-2" />
        <ColorRow label="Surfer" value={draft.colorSurfer} onChange={(c) => set("colorSurfer", c)} />
      </Section>

      <Section title="Nota">
        <textarea
          className="w-full rounded-lg border border-line bg-card px-3 py-2 text-base"
          rows={2}
          maxLength={NOTE_MAX_CHARS}
          placeholder="Facoltativa: serie, corrente, folla…"
          value={draft.note}
          onChange={(e) => set("note", e.target.value)}
        />
      </Section>

      {triedSave && missing.length > 0 && (
        <p className="text-sm text-risk-amber-ink">Manca: {missing.join(", ")}</p>
      )}
      {log.error && <p className="text-sm text-risk-red-ink">Errore: {log.error}</p>}

      <button
        type="button"
        onClick={onSave}
        disabled={saving}
        className={`w-full rounded-xl py-4 text-base font-semibold text-on-accent ${
          missing.length > 0 ? "bg-accent/50" : "bg-accent"
        }`}
      >
        {saving ? "Salvo…" : "Salva"}
      </button>

      <RecentEntries
        entries={log.entries.slice(0, RECENT_SHOWN)}
        spotName={spotName}
        onRemove={async (id) => {
          const ok = await log.remove(id);
          if (ok && lastSaved?.id === id) setLastSaved(null);
          return ok;
        }}
      />
    </div>
  );
}

/**
 * "Sono entrato alle…": sul posto (prima o dopo la sessione) si segnano spot, giorno
 * (oggi/ieri/l'altro ieri) e ora di ingresso, già proposta adesso e modificabile; il
 * resto si completa dopo entro
 * MAX_HOURS_BACK ore, da questo stesso telefono.
 */
function PendingBanner({
  pending,
  expired,
  spotName,
  canMark,
  onMark,
  onCancel,
}: {
  pending: PendingEntry | null;
  expired: boolean;
  spotName: Map<number, string>;
  canMark: boolean;
  onMark: (at: Date) => void;
  onCancel: () => void;
}) {
  const [clock, setClock] = useState(() => toClockValue(new Date()));
  const [day, setDay] = useState<EntryDay>(0);
  const result = entryTime(day, clock);
  if (pending) {
    const left = pendingHoursLeft(pending);
    return (
      <div className="rounded-xl border border-accent/40 bg-accent/10 p-3 text-sm">
        <p className="font-medium">
          Ingresso segnato · {spotName.get(pending.spotId) ?? "spot"} · {timeFmt.format(pending.observedAt)}
        </p>
        <p className="mt-1 text-ink-2">
          Completa onda, vento e colori e salva: hai ancora {left} {left === 1 ? "ora" : "ore"}.
          Per il periodo scegli la fascia solo se te la ricordi bene.
        </p>
        <button type="button" onClick={onCancel} className="mt-2 min-h-11 text-ink-3">
          Annulla l&apos;ingresso
        </button>
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-line bg-card p-3 text-sm">
      {expired && (
        <p className="mb-2 text-risk-amber-ink">
          L&apos;ultimo ingresso segnato aveva più di {MAX_HOURS_BACK} h: la previsione di quell&apos;ora non c&apos;è più.
        </p>
      )}
      <div role="group" aria-label="Giorno dell'ingresso" className="mb-2 flex gap-1.5">
        {entryDayOptions().map((o) => (
          <button
            key={o.day}
            type="button"
            aria-pressed={day === o.day}
            onClick={() => setDay(o.day)}
            className={`min-h-11 flex-1 rounded-lg border text-sm font-medium ${
              day === o.day ? "border-accent bg-accent text-on-accent" : "border-line bg-surface text-ink"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
      <label className="mb-2 flex items-center gap-2 text-base">
        <span className="flex-1">Sono entrato alle</span>
        <input
          type="time"
          className="rounded-lg border border-line bg-surface px-3 py-2 text-base"
          value={clock}
          onChange={(e) => setClock(e.target.value)}
        />
      </label>
      {!result.ok && result.reason !== "illeggibile" && (
        <p className="mb-2 text-sm text-ink-2">
          {result.reason === "futuro"
            ? "Quest'ora non è ancora arrivata: se eri in acqua ieri, scegli «Ieri»."
            : `Più di ${MAX_HOURS_BACK} h fa: la previsione di quell'ora non c'è più.`}
        </p>
      )}
      <button
        type="button"
        onClick={() => {
          if (result.ok) onMark(result.at);
        }}
        disabled={!canMark || !result.ok}
        className={`w-full rounded-lg py-3 text-base font-semibold text-on-accent ${canMark && result.ok ? "bg-accent" : "bg-accent/50"}`}
      >
        Segna l&apos;ingresso
      </button>
      <p className="mt-2 text-xs text-ink-3">
        {canMark
          ? `Segna spot e ora d'ingresso, prima o dopo la sessione; il resto lo completi dopo, entro ${MAX_HOURS_BACK} h, da questo telefono.`
          : "Scegli prima lo spot."}
      </p>
    </div>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return <p className="rounded-xl border border-line bg-card p-4 text-sm text-ink-2">{children}</p>;
}

function toggle<T>(current: T | null, value: T): T | null {
  return current === value ? null : value;
}

function Section({ title, required, children }: { title: string; required?: boolean; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-sm font-medium text-ink-2">
        {title}
        {required && <span className="text-ink-3"> *</span>}
      </h2>
      {children}
    </section>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`min-h-11 rounded-lg border px-2 text-sm font-medium ${
        active ? "border-accent bg-accent text-on-accent" : "border-line bg-card text-ink"
      }`}
    >
      {children}
    </button>
  );
}

function ColorRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: RiskColor | null;
  onChange: (c: RiskColor) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-20 shrink-0 text-sm">{label}</span>
      {RISK_COLORS.map((c) => {
        const active = value === c;
        return (
          <button
            key={c}
            type="button"
            aria-pressed={active}
            aria-label={`${label}: ${RISK_LABEL[c]}`}
            onClick={() => onChange(c)}
            className="min-h-12 flex-1 rounded-lg border-2 text-sm font-semibold"
            style={{
              borderColor: RISK_VAR[c],
              background: active ? RISK_VAR[c] : "transparent",
              color: active ? "var(--color-on-risk)" : RISK_VAR[c],
            }}
          >
            {RISK_LABEL[c]}
          </button>
        );
      })}
    </div>
  );
}

function Dot({ color }: { color: RiskColor | null }) {
  if (!color) return <span className="text-ink-3">—</span>;
  return (
    <span
      className="inline-block h-3 w-3 rounded-full align-middle"
      style={{ background: RISK_VAR[color] }}
      title={RISK_LABEL[color]}
    />
  );
}

const COMPARISON_TEXT = {
  uguale: "uguale",
  modello_piu_prudente: "modello più prudente",
  modello_meno_prudente: "modello meno prudente",
  manca_modello: "modello senza dato",
} as const;

function periodBandText(band: string | null): string {
  return PERIOD_BANDS.find((p) => p.code === band)?.label.toLowerCase() ?? "—";
}

function fmtNum(v: number | null, unit: string, digits = 1): string {
  if (v === null) return "—";
  return `${v.toLocaleString("it-IT", { maximumFractionDigits: digits })} ${unit}`;
}

/** Tu contro il modello per una registrazione. */
function Comparison({ entry }: { entry: CalibrationEntry }) {
  const rows: { level: string; mine: RiskColor; model: RiskColor | null }[] = [
    { level: "Beginner", mine: entry.my_color_beginner, model: entry.model_color_beginner },
    { level: "Surfer", mine: entry.my_color_surfer, model: entry.model_color_surfer },
  ];
  return (
    <div className="space-y-1 text-xs">
      {rows.map((r) => (
        <p key={r.level} className="flex items-center gap-2">
          <span className="w-16">{r.level}</span>
          <span>tu</span> <Dot color={r.mine} />
          <span>modello</span> <Dot color={r.model} />
          <span className="text-ink-3">{COMPARISON_TEXT[compareColors(r.mine, r.model)]}</span>
        </p>
      ))}
      <p className="text-ink-3">
        Onda tu {formatWave(entry.wave_m, entry.wave_over_max)} · modello {fmtNum(entry.model_wave_m, "m")}
      </p>
      <p className="text-ink-3">
        Al largo: Copernicus {fmtNum(entry.model_wave_cmems_m, "m", 2)} · WAM {fmtNum(entry.model_wave_wam_m, "m", 2)}
      </p>
      <p className="text-ink-3">
        Periodo tu {entry.period_s !== null ? fmtNum(entry.period_s, "s") : periodBandText(entry.period_band)} · modello{" "}
        {fmtNum(entry.model_period_s, "s")}
      </p>
      <p className="text-ink-3">
        Vento tu {entry.wind_band ?? "—"} kt · modello {fmtNum(entry.model_wind_kt, "kt", 0)}
      </p>
      {(entry.model_wind_icon2i_kt !== null || entry.model_wind_iconeu_kt !== null || entry.model_wind_ecmwf_kt !== null) && (
        <p className="text-ink-3">
          ICON-2I {fmtNum(entry.model_wind_icon2i_kt, "kt", 0)} · ICON-EU {fmtNum(entry.model_wind_iconeu_kt, "kt", 0)} ·
          ECMWF {fmtNum(entry.model_wind_ecmwf_kt, "kt", 0)}
        </p>
      )}
    </div>
  );
}

function RecentEntries({
  entries,
  spotName,
  onRemove,
}: {
  entries: CalibrationEntry[];
  spotName: Map<number, string>;
  onRemove: (id: number) => Promise<boolean>;
}) {
  // Cancellazione in due tocchi, senza finestre del browser
  const [armed, setArmed] = useState<number | null>(null);
  if (entries.length === 0) return null;
  return (
    <section className="pt-4">
      <h2 className="mb-2 text-sm font-medium text-ink-2">Ultime registrazioni</h2>
      <ul className="space-y-3">
        {entries.map((e) => (
          <li key={e.id} className="rounded-xl border border-line bg-card p-3">
            <div className="mb-2 flex items-start justify-between gap-2 text-sm">
              <span>
                <span className="font-medium">{spotName.get(e.spot_id) ?? `Spot ${e.spot_id}`}</span>
                <span className="text-ink-3"> · {timeFmt.format(new Date(e.observed_at))}</span>
              </span>
              <button
                type="button"
                className={`shrink-0 text-xs ${armed === e.id ? "font-semibold text-risk-red-ink" : "text-ink-3"}`}
                onClick={async () => {
                  if (armed !== e.id) {
                    setArmed(e.id);
                    return;
                  }
                  await onRemove(e.id);
                  setArmed(null);
                }}
              >
                {armed === e.id ? "Conferma" : "Elimina"}
              </button>
            </div>
            <Comparison entry={e} />
            {e.note && <p className="mt-1 text-xs text-ink-2">{e.note}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
