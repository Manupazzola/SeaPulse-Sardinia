"""
Meteo da dati aperti (uso commerciale ammesso, con citazione), al posto di Open-Meteo:

  0-72 h    ICON-2I  (Agenzia ItaliaMeteo-ARPAE, ~2 km, ogni ora)     CC BY 4.0
  72-120 h  ICON-EU  (DWD, ~7 km, ogni ora fino a 78 h poi ogni 3)     dati aperti DWD
  120-192 h ECMWF IFS (~25 km, ogni 3 h fino a 144 poi ogni 6)         CC BY 4.0

Per ogni punto richiesto (celle del cron + griglia della mappa) produce una serie
ORA PER ORA: vento (kt e direzione di provenienza), nuvole %, pioggia mm/h,
temperatura °C, codice meteo WMO (95-99 = temporale; ECMWF non lo fornisce).
Per le celle del cron anche il vento di OGNI modello sulle ore che copre (ICON-EU ed
ECMWF scaricano solo u/v anche sulle ore prima della loro fascia): serve all'indice
di accordo tra modelli (src/lib/engine/modelAgreement.ts), non alla serie fusa.
Dove una fonte ha passi di 3-6 ore, i valori continui si interpolano linearmente,
la pioggia si spalma uniformemente sulle ore dell'intervallo, il codice meteo si
prende dal passo più vicino.

Uso:  python pipeline/weather.py points.json weather.json
      points.json = [{"key": "...", "lat": 40.8, "lng": 8.5}, ...]
"""

import http.client
import json
import math
import re
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import eccodes
import numpy as np

HOURS = 192
UA = {"User-Agent": "SeaPulse/1.0 (previsioni surf Sardegna)"}

ICON2I_BASE = "https://meteohub.agenziaitaliameteo.it/nwp/ICON-2I_SURFACE_PRESSURE_LEVELS/"
# Da dicembre 2026 il DWD pubblica qui: <VAR>/r/<corsa ISO>/s/PT<ore>H00M.grib2, GRIB2
# non più compressi in bz2 e sulla griglia triangolare nativa (IconSampler). Il vecchio /weather/nwp/icon-eu/grib/ risponde 404.
ICONEU_BASE = "https://opendata.dwd.de/weather/nwp/v1/m/icon-eu/p/"
# Copie ufficiali degli stessi dati (Google, AWS) + sito ECMWF: con gli IP
# condivisi di GitHub Actions e all'uscita di ogni corsa i server limitano
# (429 / 503 "Slow Down"), quindi per ogni file si prova la copia successiva.
ECMWF_MIRRORS = (
    "https://storage.googleapis.com/ecmwf-open-data/",
    "https://ecmwf-forecasts.s3.eu-central-1.amazonaws.com/",
    "https://data.ecmwf.int/forecasts/",
)


def get_ecmwf(path, headers=None):
    """`path` relativo alla radice dei dati ECMWF, dalla prima copia che risponde."""
    errors = []
    for root in ECMWF_MIRRORS:
        try:
            data = get(root + path, headers=headers, attempts=3)
            time.sleep(0.2)  # niente raffiche: una richiesta alla volta, con calma
            return data
        except Exception as e:  # noqa: BLE001 — si passa alla copia dopo
            errors.append(f"{root.split('/')[2]}: {type(e).__name__}: {e}")
    raise RuntimeError(f"nessuna copia ECMWF risponde per {path} ({'; '.join(errors)})")


# nome variabile nostro -> nome nelle tre fonti
ICON2I_VARS = {"u": "U_10M", "v": "V_10M", "cloud": "CLCT", "precip_acc": "TOT_PREC", "temp_k": "T_2M", "ww": "WW"}
ICONEU_VARS = {"u": "U_10M", "v": "V_10M", "cloud": "CLCT", "precip_acc": "TOT_PREC", "temp_k": "T_2M", "ww": "WW"}
ECMWF_VARS = {"u": "10u", "v": "10v", "cloud_frac": "tcc", "precip_acc_m": "tp", "temp_k": "2t"}


def get(url, headers=None, timeout=300, attempts=6, deadline=None):
    """GET con nuovi tentativi su errori temporanei (429 troppe richieste, 5xx, rete):
    i runner di GitHub Actions condividono gli IP e i server dati limitano spesso.
    Con `deadline` (time.monotonic()) non si va oltre: TimeoutError e la fonte cade."""
    def remaining():
        left = deadline - time.monotonic() if deadline is not None else math.inf
        if left <= 0:
            raise TimeoutError(f"tempo massimo della fonte superato ({url})")
        return left

    for attempt in range(attempts):
        try:
            req = urllib.request.Request(url, headers={**UA, **(headers or {})})
            with urllib.request.urlopen(req, timeout=min(timeout, remaining())) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503, 504) or attempt == attempts - 1:
                raise
        except (OSError, http.client.HTTPException):
            # rete giù, connessione chiusa, tempo scaduto o risposta tagliata a metà
            if attempt == attempts - 1 or (deadline is not None and time.monotonic() >= deadline):
                raise
        time.sleep(min(60, 2 ** attempt * 2, remaining()))


def exists(url):
    try:
        get(url, headers={"Range": "bytes=0-0"}, timeout=60, attempts=3)
        return True
    except Exception:
        return False


def links(url, deadline=None):
    # il DWD scrive i due punti dell'ora come %3A ("2026-12-30T06%3A00/")
    page = get(url, deadline=deadline).decode("utf-8", "replace")
    return [urllib.parse.unquote(l) for l in re.findall(r'href="([^"]+)"', page)]


# ---------------------------------------------------------------- griglie GRIB

class Sampler:
    """Interpolazione bilineare su griglia regolare lat/lon, pesi calcolati una volta.
    `inside[k]` dice se il punto k cade nel dominio del modello: fuori il campione è NaN
    (mai un valore estrapolato dal bordo). Serve alla griglia larga della mappa, che a
    ovest esce dal dominio di ICON-2I; le celle del cron sono dentro tutti i modelli."""

    def __init__(self, h, points):
        g = lambda k: eccodes.codes_get(h, k)
        la1, lo1 = g("latitudeOfFirstGridPointInDegrees"), g("longitudeOfFirstGridPointInDegrees")
        di, dj = g("iDirectionIncrementInDegrees"), g("jDirectionIncrementInDegrees")
        self.ni, nj = g("Ni"), g("Nj")
        j_pos = g("jScansPositively") == 1
        self.idx = []
        self.inside = np.zeros(len(points), dtype=bool)
        for k, p in enumerate(points):
            lng = p["lng"]
            x = ((lng - lo1) % 360) / di
            y = ((p["lat"] - la1) / dj) if j_pos else ((la1 - p["lat"]) / dj)
            self.inside[k] = 0 <= x <= self.ni - 1 and 0 <= y <= nj - 1
            x0, y0 = int(math.floor(x)), int(math.floor(y))
            x0, y0 = min(max(x0, 0), self.ni - 2), min(max(y0, 0), nj - 2)
            tx, ty = x - x0, y - y0
            # il punto più vicino resta dentro la griglia anche per i punti fuori dominio (mai letti)
            xn, yn = min(max(round(x), 0), self.ni - 1), min(max(round(y), 0), nj - 1)
            self.idx.append((y0 * self.ni + x0, tx, ty, yn * self.ni + xn))

    def sample(self, values, nearest=False):
        out = np.empty(len(self.idx))
        ni = self.ni
        for k, (i00, tx, ty, inear) in enumerate(self.idx):
            if not self.inside[k]:
                out[k] = np.nan
                continue
            if nearest:
                out[k] = values[inear]
                continue
            a, b = values[i00], values[i00 + 1]
            c, d = values[i00 + ni], values[i00 + ni + 1]
            out[k] = (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty
        return out


class IconSampler:
    """Griglia triangolare nativa di ICON (~6,5 km tra i centri): le coordinate delle celle
    non sono nel file dei dati ma nei file CLAT e CLON della stessa corsa. Il campione è la
    media delle 3 celle più vicine, pesata con l'inverso della distanza (`nearest`: solo la
    più vicina). Oltre MAX_KM dalla cella più vicina si è fuori dal dominio: NaN."""

    MAX_KM = 10

    def __init__(self, lats, lngs, grid_uuid, points):
        self.grid_uuid = grid_uuid
        self.idx = np.zeros((len(points), 3), dtype=int)
        self.weights = np.zeros((len(points), 3))
        self.inside = np.zeros(len(points), dtype=bool)
        for k, p in enumerate(points):
            near = np.flatnonzero((np.abs(lats - p["lat"]) < 0.3) & (np.abs(lngs - p["lng"]) < 0.4))
            if len(near) < 3:
                continue
            km = 111.2 * np.hypot(lats[near] - p["lat"], (lngs[near] - p["lng"]) * math.cos(math.radians(p["lat"])))
            closest = np.argsort(km)[:3]
            self.inside[k] = km[closest[0]] <= self.MAX_KM
            self.idx[k] = near[closest]
            inverse = 1 / np.maximum(km[closest], 0.01)
            self.weights[k] = inverse / inverse.sum()

    def check_grid(self, h):
        """Il DWD può cambiare griglia: numeri di un'altra griglia finirebbero nel posto sbagliato."""
        uuid = eccodes.codes_get(h, "uuidOfHGrid")
        if uuid != self.grid_uuid:
            raise RuntimeError(f"ICON-EU: dati sulla griglia {uuid}, coordinate della griglia {self.grid_uuid}")

    def sample(self, values, nearest=False):
        out = values[self.idx[:, 0]] if nearest else (values[self.idx] * self.weights).sum(axis=1)
        return np.where(self.inside, out, np.nan)


def iter_messages(data):
    """(handle, valid_time UTC) per ogni messaggio GRIB in `data` (via file temporaneo:
    tagliare a fette un file da 85 MB in memoria sarebbe lentissimo)."""
    with tempfile.TemporaryFile() as f:
        f.write(data)
        f.seek(0)
        while True:
            h = eccodes.codes_grib_new_from_file(f)
            if h is None:
                break
            vd, vt = eccodes.codes_get(h, "validityDate"), eccodes.codes_get(h, "validityTime")
            valid = datetime.strptime(f"{vd}{vt:04d}", "%Y%m%d%H%M").replace(tzinfo=timezone.utc)
            yield h, valid
            eccodes.codes_release(h)


# -------------------------------------------------------------------- fonti

def icon2i(points):
    """{var: {valid_time: array per punto}} dall'ultima corsa ICON-2I completa."""
    runs = sorted((l.strip("/") for l in links(ICON2I_BASE) if re.fullmatch(r"\d{10}/", l)), reverse=True)
    for run in runs:
        files = {}
        for var, name in ICON2I_VARS.items():
            fl = [l for l in links(f"{ICON2I_BASE}{run}/{name}/") if l.endswith(".grib")]
            if not fl:
                break
            files[var] = f"{ICON2I_BASE}{run}/{name}/{fl[0]}"
        if len(files) == len(ICON2I_VARS):
            break
    else:
        raise RuntimeError("Nessuna corsa ICON-2I completa")
    out, sampler = {}, None
    for var, url in files.items():
        series = {}
        for h, valid in iter_messages(get(url)):
            if sampler is None:
                sampler = Sampler(h, points)
                print(f"ICON-2I: {int(sampler.inside.sum())} punti su {len(points)} dentro il dominio del modello")
            values = eccodes.codes_get_values(h)
            if eccodes.codes_get(h, "bitmapPresent"):
                values[values == eccodes.codes_get(h, "missingValue")] = np.nan  # fuori dal modello
            series[valid] = sampler.sample(values, nearest=(var == "ww"))
        out[var] = series
    return run, out


WIND_VARS = ("u", "v")

# Tempo massimo per ICON-EU (server DWD): a fine ottobre/inizio novembre 2026 è
# rallentato da ~4 a oltre 29 minuti e faceva scadere il job (30 min) prima di onde
# e semafori. Oltre questo limite ICON-EU cade come qualunque fonte guasta: la
# segnala attempt(), ECMWF copre le sue ore. Decisione dell'autore (02/11/2026).
ICONEU_BUDGET_S = 10 * 60
# File ICON-EU scaricati insieme (circa 200 a giro, da 1 MB): pochi, per non farsi limitare
ICONEU_PARALLEL = 4


ICONEU_LAST_STEP = 120


def iconeu_dir(name, run_t):
    return f"{ICONEU_BASE}{name}/r/{run_t:%Y-%m-%dT%H:%M}/s/"


def iconeu_file(step):
    return f"PT{step:03d}H00M.grib2"


def iconeu_sampler(points, run_t, deadline=None):
    """Campionatore con le coordinate delle celle (CLAT, CLON: gradi, fisse) della corsa."""
    coords, uuids = {}, set()
    for name in ("CLAT", "CLON"):
        for h, _ in iter_messages(get(f"{iconeu_dir(name, run_t)}{iconeu_file(0)}", deadline=deadline)):
            coords[name] = eccodes.codes_get_values(h)
            uuids.add(eccodes.codes_get(h, "uuidOfHGrid"))
    if len(uuids) != 1:
        raise RuntimeError(f"ICON-EU: CLAT e CLON su griglie diverse {uuids}")
    return IconSampler(coords["CLAT"], coords["CLON"], uuids.pop(), points)


def latest_iconeu_run(deadline=None):
    """Ultima corsa "YYYYMMDDHH" con l'ultimo passo (120 h) già pubblicato per TUTTE le variabili.
    Le corse delle 03, 09, 15 e 21 si fermano a 51 h: non bastano e si saltano da sole."""
    runs = sorted({m for l in links(f"{ICONEU_BASE}{ICONEU_VARS['ww']}/r/", deadline)
                   for m in re.findall(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}", l)}, reverse=True)
    last = iconeu_file(ICONEU_LAST_STEP)
    for run in runs:
        run_t = datetime.strptime(run, "%Y-%m-%dT%H:%M")
        if run_t.hour % 6 != 0:
            continue
        if all(any(l.endswith(last) for l in links(iconeu_dir(name, run_t), deadline)) for name in ICONEU_VARS.values()):
            return f"{run_t:%Y%m%d%H}"
    raise RuntimeError("Nessuna corsa ICON-EU completa")


def iconeu(points, after, wind_after):
    """ICON-EU dall'ultima corsa disponibile: passi validi DOPO `after`, e per il solo
    vento (confronto tra modelli) anche quelli DOPO `wind_after`.
    Tutto entro ICONEU_BUDGET_S, altrimenti TimeoutError."""
    deadline = time.monotonic() + ICONEU_BUDGET_S
    best = latest_iconeu_run(deadline)
    run_t = datetime.strptime(best, "%Y%m%d%H").replace(tzinfo=timezone.utc)
    every = list(range(0, 79)) + list(range(81, ICONEU_LAST_STEP + 1, 3))
    steps = [s for s in every if run_t + timedelta(hours=s) > after]
    # per la pioggia accumulata serve anche il passo precedente al primo usato
    all_steps = sorted(set(steps) | {max(0, (steps[0] - (1 if steps[0] <= 78 else 3)))}) if steps else []
    # per il confronto basta un passo ogni 3 ore (come ECMWF), le ore in mezzo si
    # interpolano: scaricarle tutte triplicava il tempo del passo (decisione dell'autore 24/10)
    wind_steps = sorted(set(all_steps) | {s for s in every if s % 3 == 0 and run_t + timedelta(hours=s) > wind_after})
    out, sampler = {v: {} for v in ICONEU_VARS}, iconeu_sampler(points, run_t, deadline)
    print(f"ICON-EU: {int(sampler.inside.sum())} punti su {len(points)} dentro il dominio del modello")
    wanted = [(var, f"{iconeu_dir(name, run_t)}{iconeu_file(s)}")
              for var, name in ICONEU_VARS.items() for s in (wind_steps if var in WIND_VARS else all_steps)]
    pool = ThreadPoolExecutor(ICONEU_PARALLEL)
    try:
        files = pool.map(lambda url: get(url, deadline=deadline), [url for _, url in wanted])
        for (var, _), data in zip(wanted, files):
            for h, valid in iter_messages(data):
                sampler.check_grid(h)
                out[var][valid] = sampler.sample(eccodes.codes_get_values(h), nearest=(var == "ww"))
    finally:
        pool.shutdown(cancel_futures=True)  # un file perso fa cadere la fonte: inutile scaricare gli altri
    return best, out


def ecmwf(points, after, wind_after):
    """ECMWF IFS 0.25° (dati aperti), passi validi DOPO `after` fino a HOURS dall'inizio;
    per il solo vento (confronto tra modelli) anche quelli DOPO `wind_after`."""
    today = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    base = None
    for run_t in (today + timedelta(hours=12), today, today - timedelta(hours=12), today - timedelta(hours=24)):
        candidate = f"{run_t:%Y%m%d}/{run_t:%H}z/ifs/0p25/oper/{run_t:%Y%m%d%H}0000"
        try:
            get_ecmwf(f"{candidate}-198h-oper-fc.index", headers={"Range": "bytes=0-0"})
            base = candidate
            break
        except Exception:  # noqa: BLE001 — corsa non ancora pubblicata
            continue
    if base is None:
        raise RuntimeError("Nessuna corsa ECMWF disponibile")
    every = list(range(0, 145, 3)) + list(range(150, 205, 6))
    steps = [s for s in every if run_t + timedelta(hours=s) > after]
    first = steps[0]
    prev = first - (3 if first <= 144 else 6)
    main_steps = set(steps) | ({prev} if prev >= 0 else set())
    wind_only = {s for s in every if run_t + timedelta(hours=s) > wind_after} - main_steps
    out, sampler = {v: {} for v in ECMWF_VARS}, None
    for s in sorted(main_steps | wind_only):
        wanted = {ECMWF_VARS[v] for v in WIND_VARS} if s in wind_only else set(ECMWF_VARS.values())
        idx = [json.loads(l) for l in get_ecmwf(f"{base}-{s}h-oper-fc.index").decode().splitlines() if l.strip()]
        for e in idx:
            if e.get("param") in wanted and e.get("levtype") == "sfc":
                rng = f"bytes={e['_offset']}-{e['_offset'] + e['_length'] - 1}"
                data = get_ecmwf(f"{base}-{s}h-oper-fc.grib2", headers={"Range": rng})
                for h, valid in iter_messages(data):
                    sampler = sampler or Sampler(h, points)
                    var = next(k for k, p in ECMWF_VARS.items() if p == e["param"])
                    out[var][valid] = sampler.sample(eccodes.codes_get_values(h))
    return f"{run_t:%Y%m%d%H}", out


# ------------------------------------------------------------------ fusione

def accumulated_to_intervals(acc):
    """Pioggia accumulata dall'inizio corsa -> (inizio, fine, mm) per intervallo."""
    times = sorted(acc)
    return [(a, b, np.maximum(acc[b] - acc[a], 0)) for a, b in zip(times, times[1:])]


def attempt(name, fn, empty_vars):
    """Prova una fonte: (corsa, dati, errore). Se cade, dati vuoti e l'errore da segnalare (mai silenzioso)."""
    start = time.monotonic()
    try:
        run, data = fn()
        print(f"{name}: corsa {run} in {time.monotonic() - start:.0f} s")
        return run, data, None
    except Exception as e:  # noqa: BLE001 — qualunque guasto di una fonte non deve fermare le altre
        print(f"::warning::fonte {name} non disponibile ({type(e).__name__}: {e}), si va avanti con le altre")
        return None, {v: {} for v in empty_vars}, f"{type(e).__name__}: {e}"


def main(points_path, out_path):
    points = json.load(open(points_path))
    n = len(points)
    # Ripiego automatico: ogni fonte cade da sola, le altre coprono quel che possono.
    # Dove nessuna fonte arriva il dato resta mancante (null → "—"), mai inventato.
    day_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    wind_after = day_start - timedelta(hours=1)
    run2i, a, err2i = attempt("ICON-2I", lambda: icon2i(points), ICON2I_VARS)
    after_eu = max(a["u"]) if a["u"] else wind_after
    runeu, b, erreu = attempt("ICON-EU", lambda: iconeu(points, after=after_eu, wind_after=wind_after), ICONEU_VARS)
    # vento intero di ogni modello per il confronto; la serie fusa usa solo la sua fascia
    wind_by_model = {"icon2i": a, "iconeu": {k: b[k] for k in WIND_VARS}}
    b = {**b, **{k: {t: x for t, x in b[k].items() if t > after_eu} for k in WIND_VARS}}
    after_ec = max(b["u"]) if b["u"] else after_eu
    runec, c, errec = attempt("ECMWF", lambda: ecmwf(points, after=after_ec, wind_after=wind_after), ECMWF_VARS)
    wind_by_model["ecmwf"] = {k: c[k] for k in WIND_VARS}
    c = {**c, **{k: {t: x for t, x in c[k].items() if t > after_ec} for k in WIND_VARS}}
    failed = {k: e for k, e in (("icon2i", err2i), ("iconeu", erreu), ("ecmwf", errec)) if e}

    starts = [min(d["u"]) for d in (a, b, c) if d["u"]]
    if not starts:
        raise RuntimeError(f"Nessuna fonte meteo disponibile: {failed}")
    t0 = min(starts)
    hours = [t0 + timedelta(hours=i) for i in range(HOURS + 1)]

    # campioni per variabile continua, per ora di validità, fonte a priorità più alta vince
    def merged(samples_list):
        m = {}
        for samples in reversed(samples_list):
            m.update(samples)
        return m

    ec_cloud = {t: v * 100 for t, v in c["cloud_frac"].items()}
    ec_precip = {t: v * 1000 for t, v in c["precip_acc_m"].items()}
    cont = {
        "u": merged([a["u"], b["u"], c["u"]]),
        "v": merged([a["v"], b["v"], c["v"]]),
        "cloud": merged([a["cloud"], b["cloud"], ec_cloud]),
        "temp_k": merged([a["temp_k"], b["temp_k"], c["temp_k"]]),
    }

    def interp(samples, t):
        if t in samples:
            return samples[t]
        before = [s for s in samples if s < t]
        after = [s for s in samples if s > t]
        if not before or not after:
            return np.full(n, np.nan)
        s0, s1 = max(before), min(after)
        w = (t - s0) / (s1 - s0)
        return samples[s0] * (1 - w) + samples[s1] * w

    series = {k: [interp(v, t) for t in hours] for k, v in cont.items()}
    # vento per modello, ora per ora (passi di 3-6 h interpolati come sopra; fuori dalla
    # fascia del modello NaN = null). Solo per le celle del cron e i punti di osservazione
    # (errori di previsione, scripts/forecast/verify.mts): la mappa non lo usa.
    model_series = {
        m: {k: [interp(d[k], t) for t in hours] for k in WIND_VARS} for m, d in wind_by_model.items()
    }

    # Griglia larga della mappa: a ovest esce dal dominio di ICON-2I, e nelle ore di ICON-2I
    # la serie fusa lì è vuota. Solo per i punti "grid:" il vento si prende allora da ICON-EU
    # (o da ECMWF), già scaricati per il confronto tra modelli. Celle del cron e punti di
    # osservazione non si toccano; nuvole e pioggia lì restano vuote (la mappa non le disegna).
    is_grid = np.array([p["key"].startswith("grid:") for p in points])
    filled = 0
    for i in range(len(hours)):
        hole = is_grid & ~(np.isfinite(series["u"][i]) & np.isfinite(series["v"][i]))
        if not hole.any():
            continue
        u, v = series["u"][i].copy(), series["v"][i].copy()
        for model in ("iconeu", "ecmwf"):
            mu, mv = model_series[model]["u"][i], model_series[model]["v"][i]
            use = hole & np.isfinite(mu) & np.isfinite(mv)
            u[use], v[use] = mu[use], mv[use]
            hole = hole & ~use
            filled += int(use.sum())
        series["u"][i], series["v"][i] = u, v
    if filled:
        print(f"griglia della mappa: {filled} valori di vento fuori da ICON-2I presi da ICON-EU/ECMWF")

    # pioggia: intervalli di ogni fonte, ogni fonte solo dove le precedenti non arrivano
    precip = np.full((len(hours), n), np.nan)
    covered_until = t0
    for acc in (a["precip_acc"], b["precip_acc"], ec_precip):
        for s, e, mm in accumulated_to_intervals(acc):
            if e <= covered_until:
                continue
            span = int((e - s).total_seconds() // 3600)
            for k in range(span):
                hour_end = s + timedelta(hours=k + 1)
                i = int((hour_end - t0).total_seconds() // 3600)
                if 0 <= i < len(hours) and hour_end > covered_until:
                    precip[i] = mm / span
        if acc:
            covered_until = max(covered_until, max(acc))

    ww_samples = merged([a["ww"], b["ww"]])
    ww_times = sorted(ww_samples)

    def ww_at(t):
        if not ww_times or t > ww_times[-1] + timedelta(hours=3):
            return np.full(n, np.nan)
        nearest = min(ww_times, key=lambda s: abs((s - t).total_seconds()))
        return ww_samples[nearest]

    ww = [ww_at(t) for t in hours]

    def r(x, d):
        return None if x is None or not np.isfinite(x) else round(float(x), d)

    result = {
        "t0": t0.strftime("%Y-%m-%dT%H:00"),
        "hours": len(hours),
        "runs": {"icon2i": run2i, "iconeu": runeu, "ecmwf": runec},
        # fonti cadute in questo giro (vuoto = tutto regolare): l'interfaccia lo segnala
        "degraded": sorted(failed),
        "errors": failed,
        "points": {},
    }
    def wind(u_series, v_series, k):
        u = np.array([s[k] for s in u_series])
        v = np.array([s[k] for s in v_series])
        return np.hypot(u, v) * 1.943844, (np.degrees(np.arctan2(-u, -v)) + 360) % 360

    for k, p in enumerate(points):
        speed, direction = wind(series["u"], series["v"], k)
        result["points"][p["key"]] = {
            "windKt": [r(x, 1) for x in speed],
            "windDirDeg": [r(x, 0) for x in direction],
            "cloudPct": [r(min(max(s[k], 0), 100), 0) for s in series["cloud"]],
            "precipMm": [r(max(x[k], 0), 2) for x in precip],
            "tempC": [r(s[k] - 273.15, 1) for s in series["temp_k"]],
            "weatherCode": [r(x[k], 0) for x in ww],
        }
        if p["key"].startswith(("cell:", "obs:")):
            by_model = {}
            for m, ms in model_series.items():
                sp, di = wind(ms["u"], ms["v"], k)
                by_model[m] = {"windKt": [r(x, 1) for x in sp], "windDirDeg": [r(x, 0) for x in di]}
            result["points"][p["key"]]["windByModel"] = by_model
    json.dump(result, open(out_path, "w"), separators=(",", ":"))
    print(f"ok: {n} punti, {len(hours)} ore da {result['t0']} | corse {result['runs']}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
