"""
Mare da Copernicus Marine (Mediterraneo, ~4,6 km, ogni ora, ~10 giorni), al posto
di Open-Meteo Marine. Gratuito anche per uso commerciale, con citazione
("E.U. Copernicus Marine Service Information"); serve un account gratuito:
credenziali in COPERNICUSMARINE_USERNAME / COPERNICUSMARINE_PASSWORD.

  onde:     cmems_mod_med_wav_anfc_4.2km_PT1H-i   (totale, swell primario, mare di vento)
  correnti: cmems_mod_med_phy-cur_anfc_4.2km-2D_PT1H-m  (superficie)
  acqua:    cmems_mod_med_phy-temp_anfc_4.2km-2D_PT1H-m (temperatura superficie)

Le versioni dei dataset sono fissate qui sotto: Copernicus le ritira con preavviso, e il
catalogo dà la data. Il giro avvisa RETIRE_WARN_DAYS giorni prima (retirement_notices).
Senza onde il giro si ferma (niente semafori); senza correnti, temperatura o WAM va
avanti con quei valori vuoti e risulta degradato ("degraded" nel risultato).

Per ogni punto (celle del cron + griglia della mappa) una serie ORA PER ORA.
Il modello è solo mare: un punto che cade a terra (o troppo sotto costa) prende
il valore del punto di mare più vicino entro ~15 km; se non c'è, resta vuoto
(la griglia della mappa poi riempie i buchi dai vicini, come già faceva).

Per le sole celle del cron anche l'altezza d'onda di ECMWF WAM (dati aperti ECMWF,
CC BY 4.0, 0,25° ≈ 25 km), per l'indice di accordo tra modelli
(src/lib/engine/modelAgreement.ts). WAM non sostituisce Copernicus: se non risponde
il giro va avanti e l'indice delle onde resta "—".

Uso:  python pipeline/marine.py points.json marine.json
"""

import json
import os
import sys
import time
from datetime import datetime, timedelta, timezone

import copernicusmarine
import eccodes
import numpy as np

from weather import get_ecmwf, iter_messages

HOURS = 192
# margine attorno all'area della mappa (SKY_BOUNDS in src/lib/home/weatherGrid.ts)
BOX = dict(minimum_latitude=37.9, maximum_latitude=42.2, minimum_longitude=7.0, maximum_longitude=10.7)
SEARCH_CELLS = 3  # ~15 km: oltre, meglio nessun dato che un mare lontano
# Area LARGA della mappa (GRID_BOUNDS in src/lib/home/weatherGrid.ts, più margine): Mediterraneo
# occidentale. Solo altezza e direzione dell'onda, solo per i punti "grid:" (le macchie della mappa).
# Celle del cron e punti di osservazione continuano a usare BOX, come prima.
MAP_BOX = dict(minimum_latitude=36.4, maximum_latitude=43.4, minimum_longitude=0.1, maximum_longitude=15.8)
MAP_WAVES = ["VHM0", "VMDR"]

# (dataset, versione, variabili)
WAVES = ("cmems_mod_med_wav_anfc_4.2km_PT1H-i", "202311", ["VHM0", "VMDR", "VHM0_SW1", "VMDR_SW1", "VTM01_SW1", "VHM0_WW", "VMDR_WW"])
CURRENTS = ("cmems_mod_med_phy-cur_anfc_4.2km-2D_PT1H-m", "202611", ["uo", "vo"])
# Con la versione 202611 il dataset ha cambiato NOME: "phy-tem" (202511) è diventato "phy-temp".
# Il vecchio viene ritirato il 12/01/2027 e non ha un seguito con lo stesso nome.
TEMPERATURE = ("cmems_mod_med_phy-temp_anfc_4.2km-2D_PT1H-m", "202611", ["thetao"])
RETIRE_WARN_DAYS = 14
RETRY_WAITS_S = (10, 30)  # attese tra i 3 tentativi
# WAM ha una maglia di ~25 km: un punto sotto costa prende il punto di mare più
# vicino entro questa distanza, oltre resta vuoto (meglio "—" che un mare lontano)
WAM_MAX_KM = 30


def with_retry(what, fn, waits=RETRY_WAITS_S, sleep=time.sleep):
    """fn() con nuovi tentativi ad attese crescenti; l'ultimo errore risale."""
    for attempt, wait in enumerate((*waits, None), start=1):
        try:
            return fn()
        except Exception as e:  # noqa: BLE001 — la libreria Copernicus alza tipi diversi per la rete
            if wait is None:
                raise
            print(f"{what}: tentativo {attempt} fallito ({type(e).__name__}: {e}), riprovo tra {wait} s")
            sleep(wait)


def load(source, start, end, box=BOX, variables=None):
    dataset, version, all_variables = source
    return with_retry(dataset, lambda: open_and_load(dataset, version, variables or all_variables, start, end, box))


def optional(name, fn, failed):
    """Una parte del mare di cui i semafori non hanno bisogno: se cade dopo i tentativi si
    va avanti senza (None), segnandola in `failed`."""
    try:
        return fn()
    except Exception as e:  # noqa: BLE001 — qualunque guasto: il resto del mare vale comunque
        failed[name] = f"{type(e).__name__}: {e}"
        print(f"::warning::{name} non disponibile ({failed[name]}): valori vuoti in questo giro")
        return None


def retirement_notices(now, sources=(WAVES, CURRENTS, TEMPERATURE), describe=copernicusmarine.describe):
    """Avvisi per le versioni che Copernicus ritira entro RETIRE_WARN_DAYS giorni."""
    notices = []
    for dataset, version, _ in sources:
        try:
            catalogue = describe(dataset_id=dataset, show_all_versions=True, disable_progress_bar=True)
        except Exception as e:  # noqa: BLE001 — un controllo in più: mai fermare il giro
            print(f"catalogo Copernicus non leggibile per {dataset} ({type(e).__name__}: {e})")
            continue
        parts = [q for p in catalogue.products for d in p.datasets if d.dataset_id == dataset
                 for v in d.versions if v.label == version for q in v.parts]
        for retired in {q.retired_date for q in parts if q.retired_date}:
            when = datetime.fromisoformat(str(retired).replace("Z", "+00:00"))
            if when - now <= timedelta(days=RETIRE_WARN_DAYS):
                notices.append(f"Copernicus ritira {dataset} {version} il {when:%d/%m/%Y}: passare alla versione nuova")
    return notices


def open_and_load(dataset, version, variables, start, end, box):
    ds = copernicusmarine.open_dataset(
        dataset_id=dataset,
        dataset_version=version,
        variables=variables,
        # formato ottimizzato per SERIE TEMPORALI (lunghe su area piccola), non
        # per mappe: con quello "geo" scaricava un'ora alla volta, lentissimo
        service="arco-time-series",
        # passate esplicite: la libreria cerca COPERNICUSMARINE_SERVICE_*, e senza
        # credenziali si ferma a chiederle sul terminale (bloccava tutto)
        username=os.environ["COPERNICUSMARINE_USERNAME"],
        password=os.environ["COPERNICUSMARINE_PASSWORD"],
        start_datetime=start.strftime("%Y-%m-%dT%H:%M:%S"),
        end_datetime=end.strftime("%Y-%m-%dT%H:%M:%S"),
        **box,
    )
    if "depth" in ds.dims:
        ds = ds.isel(depth=0)
    return ds.load()


def nearest_sea(lats, lngs, valid, lat, lng):
    """Indici (y, x) del punto di mare più vicino entro SEARCH_CELLS, o None."""
    y0 = int(np.abs(lats - lat).argmin())
    x0 = int(np.abs(lngs - lng).argmin())
    best, best_d = None, None
    for dy in range(-SEARCH_CELLS, SEARCH_CELLS + 1):
        for dx in range(-SEARCH_CELLS, SEARCH_CELLS + 1):
            y, x = y0 + dy, x0 + dx
            if 0 <= y < len(lats) and 0 <= x < len(lngs) and valid[y, x]:
                d = (lats[y] - lat) ** 2 + ((lngs[x] - lng) * np.cos(np.radians(lat))) ** 2
                if best_d is None or d < best_d:
                    best, best_d = (y, x), d
    return best


class WamSampler:
    """Bilineare sui 4 punti di mare attorno; se uno è terra, il punto di mare più
    vicino entro WAM_MAX_KM; altrimenti nessun valore. La maschera terra/mare di WAM
    è fissa, quindi la scelta si fa una volta sul primo campo."""

    def __init__(self, h, values, points):
        g = lambda k: eccodes.codes_get(h, k)
        la1, lo1 = g("latitudeOfFirstGridPointInDegrees"), g("longitudeOfFirstGridPointInDegrees")
        di, dj = g("iDirectionIncrementInDegrees"), g("jDirectionIncrementInDegrees")
        ni, nj = g("Ni"), g("Nj")
        sign = 1 if g("jScansPositively") == 1 else -1
        valid = np.isfinite(values)
        self.plan = []
        for p in points:
            x = ((p["lng"] - lo1) % 360) / di
            y = sign * (p["lat"] - la1) / dj
            x0, y0 = min(max(int(np.floor(x)), 0), ni - 2), min(max(int(np.floor(y)), 0), nj - 2)
            corners = [y0 * ni + x0, y0 * ni + x0 + 1, (y0 + 1) * ni + x0, (y0 + 1) * ni + x0 + 1]
            if all(valid[i] for i in corners):
                tx, ty = x - x0, y - y0
                self.plan.append((corners, [(1 - tx) * (1 - ty), tx * (1 - ty), (1 - tx) * ty, tx * ty]))
                continue
            best, best_km = None, WAM_MAX_KM
            for yy in range(y0 - 2, y0 + 4):
                for xx in range(x0 - 2, x0 + 4):
                    i = yy * ni + xx
                    if not (0 <= yy < nj and 0 <= xx < ni and valid[i]):
                        continue
                    lat = la1 + sign * yy * dj
                    dlng = (lo1 + xx * di - p["lng"] + 180) % 360 - 180  # la griglia ECMWF parte da 180°
                    km = 111.2 * np.hypot(lat - p["lat"], dlng * np.cos(np.radians(p["lat"])))
                    if km <= best_km:
                        best, best_km = i, km
            self.plan.append(([best], [1.0]) if best is not None else None)

    def sample(self, values):
        return np.array([np.nan if pl is None else float(np.dot(values[pl[0]], pl[1])) for pl in self.plan])


def wam(points, start, end):
    """Altezza d'onda significativa (swh) di ECMWF WAM dall'ultima corsa 00/12 UTC:
    (corsa, {ora di validità: array per punto}), solo sui passi tra start ed end."""
    today = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    for run_t in (today + timedelta(hours=12), today, today - timedelta(hours=12), today - timedelta(hours=24)):
        base = f"{run_t:%Y%m%d}/{run_t:%H}z/ifs/0p25/wave/{run_t:%Y%m%d%H}0000"
        try:
            get_ecmwf(f"{base}-198h-wave-fc.index", headers={"Range": "bytes=0-0"})
            break
        except Exception:  # noqa: BLE001 — corsa non ancora pubblicata
            continue
    else:
        raise RuntimeError("Nessuna corsa ECMWF WAM disponibile")
    steps = [s for s in list(range(0, 145, 3)) + list(range(150, 205, 6)) if start <= run_t + timedelta(hours=s) <= end]
    out, sampler = {}, None
    for s in steps:
        idx = [json.loads(l) for l in get_ecmwf(f"{base}-{s}h-wave-fc.index").decode().splitlines() if l.strip()]
        e = next(e for e in idx if e.get("param") == "swh")
        data = get_ecmwf(f"{base}-{s}h-wave-fc.grib2", headers={"Range": f"bytes={e['_offset']}-{e['_offset'] + e['_length'] - 1}"})
        for h, valid in iter_messages(data):
            values = eccodes.codes_get_values(h)
            if eccodes.codes_get(h, "bitmapPresent"):
                values[values == eccodes.codes_get(h, "missingValue")] = np.nan  # terra
            sampler = sampler or WamSampler(h, values, points)
            out[valid] = sampler.sample(values)
    return f"{run_t:%Y%m%d%H}", out


def main(points_path, out_path):
    points = json.load(open(points_path))
    t0 = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    end = t0 + timedelta(hours=HOURS)

    failed = {}
    waves = load(WAVES, t0, end)
    cur = optional("correnti", lambda: load(CURRENTS, t0, end), failed)
    tem = optional("temperatura", lambda: load(TEMPERATURE, t0, end), failed)

    times = [datetime.utcfromtimestamp(t.astype("datetime64[s]").astype(int)).replace(tzinfo=timezone.utc) for t in waves["time"].values]
    hours = [t0 + timedelta(hours=i) for i in range(HOURS + 1)]
    t_index = {t: i for i, t in enumerate(times)}

    def aligned(ds, var):
        """(ore, y, x) sulle ore richieste: ore mancanti = NaN."""
        dtimes = [datetime.utcfromtimestamp(t.astype("datetime64[s]").astype(int)).replace(tzinfo=timezone.utc) for t in ds["time"].values]
        di = {t: i for i, t in enumerate(dtimes)}
        a = ds[var].values
        out = np.full((len(hours),) + a.shape[1:], np.nan)
        for k, t in enumerate(hours):
            if t in di:
                out[k] = a[di[t]]
        return out, ds["latitude"].values, ds["longitude"].values

    fields = {}
    for source, ds in ((WAVES, waves), (CURRENTS, cur), (TEMPERATURE, tem)):
        for v in source[2]:
            fields[v] = aligned(ds, v) if ds is not None else None

    def series(var, p):
        if fields[var] is None:
            return np.full(len(hours), np.nan)  # parte caduta: vuota, mai inventata
        arr, lats, lngs = fields[var]
        valid = np.isfinite(arr).any(axis=0)
        idx = nearest_sea(lats, lngs, valid, p["lat"], p["lng"])
        if idx is None:
            return np.full(len(hours), np.nan)
        return arr[:, idx[0], idx[1]]

    # Onde dell'area larga, per le macchie della mappa. Se non arrivano il giro va avanti:
    # i punti della griglia usano l'area piccola e fuori da lì restano vuoti (mai un mare lontano).
    started = datetime.now(timezone.utc)
    try:
        wide = load(WAVES, t0, end, MAP_BOX, MAP_WAVES)
        map_fields = {v: aligned(wide, v) for v in MAP_WAVES}
        print(f"onde dell'area larga: {wide.sizes['latitude']} x {wide.sizes['longitude']} punti in {(datetime.now(timezone.utc) - started).total_seconds():.0f} s")
    except Exception as e:  # noqa: BLE001 — la mappa larga è un extra: mai fermare le previsioni per lei
        map_fields = {v: fields[v] for v in MAP_WAVES}
        failed["mappa"] = f"{type(e).__name__}: {e}"
        print(f"::warning::Onde dell'area larga non disponibili ({type(e).__name__}: {e}): la mappa mostra solo il mare attorno alla Sardegna")
    map_valid = {v: np.isfinite(map_fields[v][0]).any(axis=0) for v in MAP_WAVES}

    def map_series(var, p):
        """Serie di un punto della griglia della mappa; vuota se il punto è fuori dall'area scaricata."""
        arr, lats, lngs = map_fields[var]
        half = abs(float(lats[1] - lats[0])) / 2
        if not (lats.min() - half <= p["lat"] <= lats.max() + half and lngs.min() - half <= p["lng"] <= lngs.max() + half):
            return np.full(len(hours), np.nan)
        idx = nearest_sea(lats, lngs, map_valid[var], p["lat"], p["lng"])
        if idx is None:
            return np.full(len(hours), np.nan)
        return arr[:, idx[0], idx[1]]

    def r(x, d):
        return None if not np.isfinite(x) else round(float(x), d)

    # ECMWF WAM solo per le celle del cron (indice di accordo) e i punti di osservazione
    # (errori di previsione, scripts/forecast/verify.mts); passi di 3-6 h
    # interpolati linearmente sulle ore, fuori dalla corsa = null
    cells = [p for p in points if p["key"].startswith(("cell:", "obs:"))]
    started = datetime.now(timezone.utc)
    try:
        wam_run, wam_samples = wam(cells, t0, end)
        print(f"ECMWF WAM: corsa {wam_run} in {(datetime.now(timezone.utc) - started).total_seconds():.0f} s")
        wam_error = None
    except Exception as e:  # noqa: BLE001 — l'indice è un extra: mai fermare il mare per lui
        wam_run, wam_samples, wam_error = None, {}, f"{type(e).__name__}: {e}"
        failed["wam"] = wam_error
        print(f"::warning::ECMWF WAM non disponibile ({wam_error}): indice di accordo delle onde vuoto")
    wam_times = sorted(wam_samples)

    def wam_at(t, k):
        if t in wam_samples:
            return wam_samples[t][k]
        before = [s for s in wam_times if s < t]
        after = [s for s in wam_times if s > t]
        if not before or not after:
            return np.nan
        s0, s1 = before[-1], after[0]
        w = (t - s0) / (s1 - s0)
        return wam_samples[s0][k] * (1 - w) + wam_samples[s1][k] * w

    wam_index = {p["key"]: k for k, p in enumerate(cells)}

    result = {
        "t0": t0.strftime("%Y-%m-%dT%H:00"),
        "hours": len(hours),
        "wam": {"run": wam_run, "error": wam_error},
        # parti cadute in questo giro (vuoto = tutto regolare) e avvisi di ritiro dei dataset
        "degraded": sorted(failed),
        "errors": failed,
        "notices": retirement_notices(datetime.now(timezone.utc)),
        "points": {},
    }
    for p in points:
        if p["key"].startswith("grid:"):
            # punti della mappa: bastano altezza e direzione dell'onda (waveGridFromPipeline)
            result["points"][p["key"]] = {
                "waveHeightM": [r(x, 2) for x in map_series("VHM0", p)],
                "waveDirectionDeg": [r(x, 0) for x in map_series("VMDR", p)],
            }
            continue
        uo, vo = series("uo", p), series("vo", p)
        speed_kmh = np.hypot(uo, vo) * 3.6
        towards = (np.degrees(np.arctan2(uo, vo)) + 360) % 360  # direzione VERSO cui va la corrente
        s = {v: series(v, p) for v in WAVES[2]}
        result["points"][p["key"]] = {
            "waveHeightM": [r(x, 2) for x in s["VHM0"]],
            "waveDirectionDeg": [r(x, 0) for x in s["VMDR"]],
            "swellWaveHeightM": [r(x, 2) for x in s["VHM0_SW1"]],
            "swellWaveDirectionDeg": [r(x, 0) for x in s["VMDR_SW1"]],
            "swellWavePeriodS": [r(x, 1) for x in s["VTM01_SW1"]],
            "windWaveHeightM": [r(x, 2) for x in s["VHM0_WW"]],
            "windWaveDirectionDeg": [r(x, 0) for x in s["VMDR_WW"]],
            "currentKmh": [r(x, 2) for x in speed_kmh],
            "currentDirectionDeg": [r(x, 0) for x in towards],
            "seaTemperatureC": [r(x, 1) for x in series("thetao", p)],
        }
        if p["key"] in wam_index:
            k = wam_index[p["key"]]
            result["points"][p["key"]]["waveHeightWamM"] = [r(wam_at(t, k), 2) for t in hours]
    json.dump(result, open(out_path, "w"), separators=(",", ":"))
    last = max(t for t in times) if times else None
    print(f"ok: {len(points)} punti, {len(hours)} ore da {result['t0']} | onde fino a {last:%Y-%m-%dT%H} | WAM {wam_run}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
