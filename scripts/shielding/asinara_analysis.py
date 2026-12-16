"""
Stima della schermatura del Golfo dell'Asinara per spot e direzione dello swell.
Metodo (note di ricerca dell'autore sulla schermatura del Golfo dell'Asinara, punti 1 e 11):
  K_H = Hs_swell(cella dello spot) / Hs_swell(punto al largo), ora per ora,
  per settore di direzione di PROVENIENZA dello swell al largo (settori da 22,5°),
  solo con Hs al largo >= MIN_REF; mediana e quartili per settore.
Dati: rianalisi Copernicus cmems_mod_med_wav_my_4.2km_PT1H-i (MEDSEA_MULTIYEAR_WAV_006_012),
variabili VHM0_SW1, VMDR_SW1, 3 anni (2021-2023). RISULTATO = STIMA DA MODELLO PROVVISORIA:
maglia ~4,6 km, la cella dello spot è la cella di mare più vicina (2-5 km), non la line-up.

Riferimenti al largo (celle Copernicus):
  A 41.35N 8.20E (ovest del golfo)  per i settori 247,5°-22,5° (WSW-NW-N);
  B 41.40N 9.70E (est della Corsica) per i settori 22,5°-135° (NNE-ESE): ad ovest la Corsica ripara.
Non si memorizzano i settori da terra/sottovento (135°-247,5°): lì il rapporto confronta
sistemi d'onda diversi e non è una schermatura. Settori con meno di MIN_N ore: nessuna riga.

Uso:
  1) scarica (serve account Copernicus, variabili COPERNICUSMARINE_*):
       python asinara_analysis.py download west.nc east.nc
  2) analizza e scrive la migrazione:
       python asinara_analysis.py sql west.nc east.nc ../../supabase/migrations/0017_spot_swell_shielding_data.sql
"""
import os
import sys
from datetime import date

import numpy as np

DATASET = "cmems_mod_med_wav_my_4.2km_PT1H-i"
VARS = ["VHM0_SW1", "VMDR_SW1", "VTM01_SW1"]
WEST_BOX = dict(minimum_latitude=40.4, maximum_latitude=41.5, minimum_longitude=7.8, maximum_longitude=9.1)
EAST_BOX = dict(minimum_latitude=40.8, maximum_latitude=41.7, minimum_longitude=8.9, maximum_longitude=10.0)
PERIOD = ("2021-01-01T00:00:00", "2023-12-31T23:00:00")
REF_A = (41.35, 8.20)
REF_B = (41.40, 9.70)
MIN_REF = 0.5  # m: sotto, il rapporto è rumore di arrotondamento del modello (scelta di analisi, non di sicurezza)
MIN_N = 30     # ore minime per settore
SPOTS = {  # slug: (lat, lng)
    "platamona-beachbreak": (40.819341, 8.461822),
    "platamona-torretta": (40.820691, 8.454805),
    "marritza": (40.871582, 8.628347),
    "lu-bagnu-right": (40.906257, 8.688134),
    "lu-bagnu-left": (40.906915, 8.688869),
    "la-ciaccia": (40.918954, 8.777462),
    "badesi": (40.995, 8.870),
    "la-marinedda": (41.016269, 8.886206),
}
NAMES = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"]
# settori memorizzati (indici di NAMES): WSW..NNW, N, NNE..ESE, cioè 247,5°-135°
STORED = [11, 12, 13, 14, 15, 0, 1, 2, 3, 4, 5]
REF_B_SECTORS = {1, 2, 3, 4, 5}


def download(west_path, east_path):
    import copernicusmarine as cm

    for box, path in ((WEST_BOX, west_path), (EAST_BOX, east_path)):
        ds = cm.open_dataset(
            dataset_id=DATASET, service="arco-time-series", variables=VARS,
            username=os.environ["COPERNICUSMARINE_USERNAME"], password=os.environ["COPERNICUSMARINE_PASSWORD"],
            start_datetime=PERIOD[0], end_datetime=PERIOD[1], **box,
        )
        ds.load().to_netcdf(path)  # richiede scipy o netCDF4


def nearest_sea(ds, lat, lng, maxk=3):
    la, lo = ds.latitude.values, ds.longitude.values
    valid = np.isfinite(ds.VHM0_SW1.values).any(axis=0)
    y0, x0 = abs(la - lat).argmin(), abs(lo - lng).argmin()
    best = None
    for dy in range(-maxk, maxk + 1):
        for dx in range(-maxk, maxk + 1):
            y, x = y0 + dy, x0 + dx
            if 0 <= y < len(la) and 0 <= x < len(lo) and valid[y, x]:
                d = np.hypot(la[y] - lat, (lo[x] - lng) * np.cos(np.radians(lat))) * 111
                if best is None or d < best[0]:
                    best = (d, y, x)
    return best


def sql(west_path, east_path, out_path):
    import xarray as xr

    west, east = xr.open_dataset(west_path).load(), xr.open_dataset(east_path).load()

    def ref_series(ds, point):
        _, y, x = nearest_sea(ds, *point)
        return (ds.latitude.values[y], ds.longitude.values[x]), ds.VHM0_SW1.values[:, y, x], ds.VMDR_SW1.values[:, y, x]

    (a_pos, a_h, a_d), (b_pos, b_h, b_d) = ref_series(west, REF_A), ref_series(east, REF_B)
    rows = []
    for slug, (lat, lng) in SPOTS.items():
        dist, y, x = nearest_sea(west, lat, lng)
        spot_h = west.VHM0_SW1.values[:, y, x]
        cell = (west.latitude.values[y], west.longitude.values[x])
        for k in STORED:
            use_b = k in REF_B_SECTORS
            ref_h, ref_d, pos = (b_h, b_d, b_pos) if use_b else (a_h, a_d, a_pos)
            lo, hi = k * 22.5, k * 22.5 + 22.5
            m = (ref_d >= lo) & (ref_d < hi) & (ref_h >= MIN_REF)
            n = int(m.sum())
            if n < MIN_N:
                continue
            r = spot_h[m] / ref_h[m]
            rows.append((slug, lo, hi, float(np.median(r)), pos, n, float(np.percentile(r, 25)), float(np.percentile(r, 75)), cell, dist, NAMES[k]))

    lines = [
        f"-- Dati iniziali di spot_swell_shielding ({date.today().isoformat()}), generati da scripts/shielding/asinara_analysis.py.",
        "-- STIMA DA MODELLO PROVVISORIA: rianalisi Copernicus (maglia ~4,6 km), cella di mare più vicina allo spot,",
        f"-- 2021-2023, Hs swell al largo >= {MIN_REF} m, almeno {MIN_N} ore per settore. Non validata su osservazioni.",
        "-- Il motore NON legge ancora questa tabella (vale src/lib/engine/shielding.ts).",
        "",
        "insert into spot_swell_shielding (spot_id, direction_from_min, direction_from_max, height_factor, reference_point,",
        "  source_type, source_reference, sample_count, spread_low, spread_high, validation_status) values",
    ]
    vals = []
    for slug, lo, hi, med, pos, n, p25, p75, cell, dist, nm in rows:
        ref = f"Copernicus {pos[0]:.2f}N {pos[1]:.2f}E"
        src = (f"{DATASET} v202511, VHM0_SW1/VMDR_SW1, 2021-2023; settore {nm}; "
               f"cella spot {cell[0]:.2f}N {cell[1]:.2f}E a {dist:.1f} km; spread = quartili 25-75")
        vals.append(
            f"  ((select id from spots where slug = '{slug}'), {lo}, {hi}, {med:.3f}, '{ref}', "
            f"'rianalisi_copernicus', '{src}', {n}, {p25:.3f}, {p75:.3f}, 'stima_da_modello')"
        )
    lines.append(",\n".join(vals) + ";")
    open(out_path, "w").write("\n".join(lines) + "\n")
    print(f"{len(rows)} righe -> {out_path}")


if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "download":
        download(*sys.argv[2:4])
    elif cmd == "sql":
        sql(*sys.argv[2:5])
    else:
        sys.exit(__doc__)
