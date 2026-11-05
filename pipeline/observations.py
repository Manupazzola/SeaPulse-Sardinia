"""
Osservazioni vere delle ultime ore per gli errori di previsione (S5 calibrazione
automatica, 05/11/2026). Scarica e basta: l'ora intera, i controlli di scala e il
confronto con la previsione li fa scripts/forecast/verify.mts
(src/lib/verification/forecastErrors.ts).

  vento  METAR degli aeroporti da aviationweather.gov (NOAA, pubblico dominio, nessuna
         chiave): vento medio di 10 minuti, nodi; "VRB" = direzione null.
  onde   boe fisse di Copernicus Marine In Situ (INSITU_MED_PHYBGCWAV_DISCRETE_MYNRT_013_035),
         file giornalieri "latest" pubblici (senza credenziali). Solo valori con controllo di
         qualità 1 o 2 (buono / probabilmente buono). Altezza: VHM0 (spettrale) se c'è,
         altrimenti VAVH (H1/3 da zero crossing, di solito qualche % sotto VHM0).
         Citazione: "E.U. Copernicus Marine Service Information".

Una fonte che non risponde dà un avviso e lascia vuota la sua parte: mai valori inventati.

Uso:  python pipeline/observations.py stations.json observations.json
"""

import json
import sys
import tempfile
import urllib.request
from datetime import datetime, timedelta, timezone

import numpy as np
import xarray as xr

HOURS_BACK = 72
USER_AGENT = "SeaPulse-pipeline (previsioni mare Sardegna)"
METAR_URL = "https://aviationweather.gov/api/data/metar?ids={ids}&hours={hours}&format=json"
INSITU_DATASET = "cmems_obs-ins_med_phybgcwav_mynrt_na_irr"
# indirizzo dei file "latest" al 05/11/2026; si chiede prima al catalogo, questo è il ripiego
INSITU_LATEST = (
    "https://s3.waw3-1.cloudferro.com/mdl-native-03/native/INSITU_MED_PHYBGCWAV_DISCRETE_MYNRT_013_035/"
    "cmems_obs-ins_med_phybgcwav_mynrt_na_irr_202311/latest"
)
GOOD_QC = (1, 2)


def get(url, timeout=60):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def metar(codes):
    if not codes:
        return []
    data = json.loads(get(METAR_URL.format(ids=",".join(codes), hours=HOURS_BACK)))
    out = []
    for m in data:
        wdir = m.get("wdir")
        out.append({
            "station": m["icaoId"],
            "time": datetime.fromtimestamp(m["obsTime"], timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "windKt": m.get("wspd"),
            "windDirDeg": wdir if isinstance(wdir, (int, float)) else None,
        })
    return out


def insitu_base():
    try:
        import copernicusmarine

        cat = copernicusmarine.describe(dataset_id=INSITU_DATASET, disable_progress_bar=True)
        for product in cat.products:
            for ds in product.datasets:
                for version in ds.versions:
                    for part in version.parts:
                        if part.name == "latest":
                            for s in part.services:
                                if s.service_name == "original-files":
                                    return s.uri.rstrip("/")
    except Exception as e:  # noqa: BLE001 — il catalogo è comodo, non necessario
        print(f"catalogo Copernicus non letto ({type(e).__name__}: {e}), uso l'indirizzo noto")
    return INSITU_LATEST


def buoy(codes):
    if not codes:
        return []
    base = insitu_base()
    now = datetime.now(timezone.utc)
    day, days = (now - timedelta(hours=HOURS_BACK)).date(), []
    while day <= now.date():
        days.append(day.strftime("%Y%m%d"))
        day += timedelta(days=1)
    out = []
    for code in codes:
        for day in days:
            url = f"{base}/{day}/GL_TS_MO_{code}_{day}.nc"
            try:
                raw = get(url)
            except Exception as e:  # noqa: BLE001 — giorno senza file (boa ferma, file non ancora uscito)
                print(f"boa {code} {day}: nessun file ({type(e).__name__})")
                continue
            with tempfile.NamedTemporaryFile(suffix=".nc") as f:
                f.write(raw)
                f.flush()
                with xr.open_dataset(f.name) as ds:
                    var = "VHM0" if "VHM0" in ds else "VAVH" if "VAVH" in ds else None
                    if var is None:
                        print(f"boa {code} {day}: nessuna altezza d'onda nel file")
                        continue
                    h = ds[var].values.reshape(len(ds["TIME"]), -1)[:, 0]
                    qc = ds[f"{var}_QC"].values.reshape(len(ds["TIME"]), -1)[:, 0] if f"{var}_QC" in ds else np.ones(len(h))
                    tqc = ds["TIME_QC"].values if "TIME_QC" in ds else np.ones(len(h))
                    for t, v, q, tq in zip(ds["TIME"].values, h, qc, tqc):
                        if not np.isfinite(v) or q not in GOOD_QC or tq not in GOOD_QC:
                            continue
                        out.append({
                            "station": code,
                            "time": np.datetime_as_string(t, unit="s") + "Z",
                            "waveM": round(float(v), 2),
                        })
    return out


def main(stations_path, out_path):
    stations = json.load(open(stations_path))
    wind_codes = [s["code"] for s in stations if s["kind"] == "wind"]
    wave_codes = [s["code"] for s in stations if s["kind"] == "wave"]
    result = {"wind": [], "wave": [], "errors": {}}
    for name, fn, codes in (("metar", metar, wind_codes), ("boe", buoy, wave_codes)):
        try:
            result["wind" if name == "metar" else "wave"] = fn(codes)
        except Exception as e:  # noqa: BLE001 — una fonte caduta non ferma l'altra
            result["errors"][name] = f"{type(e).__name__}: {e}"
            print(f"::warning::osservazioni {name} non disponibili ({type(e).__name__}: {e})")
    json.dump(result, open(out_path, "w"), separators=(",", ":"))
    print(f"ok: {len(result['wind'])} METAR, {len(result['wave'])} valori di boa → {out_path}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
