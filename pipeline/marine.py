"""
Mare da Copernicus Marine (Mediterraneo, ~4,6 km, ogni ora, ~10 giorni), al posto
di Open-Meteo Marine. Gratuito anche per uso commerciale, con citazione
("E.U. Copernicus Marine Service Information"); serve un account gratuito:
credenziali in COPERNICUSMARINE_USERNAME / COPERNICUSMARINE_PASSWORD.

  onde:     cmems_mod_med_wav_anfc_4.2km_PT1H-i   (totale, swell primario, mare di vento)
  correnti: cmems_mod_med_phy-cur_anfc_4.2km-2D_PT1H-m  (superficie)
  acqua:    cmems_mod_med_phy-tem_anfc_4.2km-2D_PT1H-m  (temperatura superficie)

Per ogni punto (celle del cron + griglia della mappa) una serie ORA PER ORA.
Il modello è solo mare: un punto che cade a terra (o troppo sotto costa) prende
il valore del punto di mare più vicino entro ~15 km; se non c'è, resta vuoto
(la griglia della mappa poi riempie i buchi dai vicini, come già faceva).

Uso:  python pipeline/marine.py points.json marine.json
"""

import json
import os
import sys
from datetime import datetime, timedelta, timezone

import copernicusmarine
import numpy as np

HOURS = 192
# margine attorno all'area della mappa (SKY_BOUNDS in src/lib/home/weatherGrid.ts)
BOX = dict(minimum_latitude=37.9, maximum_latitude=42.2, minimum_longitude=7.0, maximum_longitude=10.7)
SEARCH_CELLS = 3  # ~15 km: oltre, meglio nessun dato che un mare lontano

WAVES = ("cmems_mod_med_wav_anfc_4.2km_PT1H-i", ["VHM0", "VMDR", "VHM0_SW1", "VMDR_SW1", "VTM01_SW1", "VHM0_WW", "VMDR_WW"])
CURRENTS = ("cmems_mod_med_phy-cur_anfc_4.2km-2D_PT1H-m", ["uo", "vo"])
TEMPERATURE = ("cmems_mod_med_phy-tem_anfc_4.2km-2D_PT1H-m", ["thetao"])


def load(dataset, variables, start, end):
    ds = copernicusmarine.open_dataset(
        dataset_id=dataset,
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
        **BOX,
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


def main(points_path, out_path):
    points = json.load(open(points_path))
    t0 = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    end = t0 + timedelta(hours=HOURS)

    waves = load(*WAVES, t0, end)
    cur = load(*CURRENTS, t0, end)
    tem = load(*TEMPERATURE, t0, end)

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
    for v in WAVES[1]:
        fields[v] = aligned(waves, v)
    for v in ("uo", "vo"):
        fields[v] = aligned(cur, v)
    fields["thetao"] = aligned(tem, "thetao")

    def series(var, p):
        arr, lats, lngs = fields[var]
        valid = np.isfinite(arr).any(axis=0)
        idx = nearest_sea(lats, lngs, valid, p["lat"], p["lng"])
        if idx is None:
            return np.full(len(hours), np.nan)
        return arr[:, idx[0], idx[1]]

    def r(x, d):
        return None if not np.isfinite(x) else round(float(x), d)

    result = {"t0": t0.strftime("%Y-%m-%dT%H:00"), "hours": len(hours), "points": {}}
    for p in points:
        uo, vo = series("uo", p), series("vo", p)
        speed_kmh = np.hypot(uo, vo) * 3.6
        towards = (np.degrees(np.arctan2(uo, vo)) + 360) % 360  # direzione VERSO cui va la corrente
        s = {v: series(v, p) for v in WAVES[1]}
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
    json.dump(result, open(out_path, "w"), separators=(",", ":"))
    last = max(t for t in times) if times else None
    print(f"ok: {len(points)} punti, {len(hours)} ore da {result['t0']} | onde fino a {last:%Y-%m-%dT%H}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
