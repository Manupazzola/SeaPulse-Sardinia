"""
Genera public/drive-times.json: minuti di guida da una griglia di punti della Sardegna a ogni
spot PUBBLICO (gli archiviati non si leggono con la chiave pubblica, quindi non ci finiscono).
Il telefono cerca da solo la propria riga (src/lib/home/driveTimes.ts): nessun servizio di
routing riceve la posizione. Da rilanciare quando si aggiunge, sposta o archivia uno spot.

Strade: OpenStreetMap (ODbL), estratto Geofabrik "isole" (~217 MB):
  https://download.geofabrik.de/europe/italy/isole/isole-latest.osm.pbf
Motore: Valhalla (MIT), in locale:  pip install pyvalhalla numpy

Uso (cartella di lavoro temporanea, fuori dal progetto):
  NEXT_PUBLIC_SUPABASE_URL=… NEXT_PUBLIC_SUPABASE_ANON_KEY=… \\
  python scripts/build-drive-times.py isole.osm.pbf /cartella/temporanea
"""

import base64
import datetime
import json
import math
import os
import random
import subprocess
import sys
import time
import urllib.error
import urllib.request

import numpy as np
import valhalla
from valhalla.config import get_config

# Stesso riquadro di driveTimes.ts (SARDINIA). Passo ~2,8 km.
SOUTH, NORTH, WEST, EAST = 38.8, 41.35, 8.1, 9.9
STEP_LAT, STEP_LNG = 0.025, 0.032
UNIT_MIN = 2
NO_ROAD = 255
# Un punto della griglia più lontano di così da una strada è mare o montagna: nessun valore.
MAX_SNAP_M = 2500
BATCH = 50
# Spot agganciato a una strada scollegata (privata, di servizio): si usa la strada normale più vicina entro
# questa distanza, da fare a piedi. Oltre, lo spot resta "non raggiungibile in auto": meglio di un tempo falso.
MAX_WALK_M = 500
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "drive-times.json")
AUTO = {"costing": "auto", "costing_options": {"auto": {"exclude_ferries": True, "use_ferry": 0}}}


def public_spots():
    url = os.environ["NEXT_PUBLIC_SUPABASE_URL"] + "/rest/v1/spots?select=slug,lat,lng&visibility=eq.pubblico&order=slug"
    request = urllib.request.Request(url, headers={"apikey": os.environ["NEXT_PUBLIC_SUPABASE_ANON_KEY"]})
    for wait in (2, 4, 8, 16, 30, 60, 60, None):
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                return json.load(response)
        except urllib.error.URLError:
            if wait is None:
                raise
            time.sleep(wait)


def build_actor(pbf, work):
    tiles = os.path.join(work, "tiles")
    ready = os.path.isdir(tiles)
    os.makedirs(tiles, exist_ok=True)
    config = get_config(tile_extract="", tile_dir=tiles, verbose=False)
    config["service_limits"]["auto"].update(max_matrix_distance=1_000_000, max_matrix_location_pairs=100_000, max_locations=10_000)
    config["mjolnir"]["concurrency"] = 4
    path = os.path.join(work, "valhalla.json")
    with open(path, "w") as f:
        json.dump(config, f)
    if not ready:
        with open(os.path.join(work, "tiles.log"), "w") as log:
            subprocess.run([os.path.join(os.path.dirname(valhalla.__file__), "bin", "valhalla_build_tiles"), "-c", path, pbf], check=True, stdout=log, stderr=log)
    return valhalla.Actor(config)


def road(point):
    """Aggancio alle sole strade normali: su sterrati e strade private i tempi sballavano di decine di minuti."""
    return {"lat": point[0], "lon": point[1], "search_filter": {"min_road_class": "residential"}, "minimum_reachability": 200}


def snapped(actor, points):
    """Per ogni punto: (lat, lng, metri) sulla strada normale più vicina, o None."""
    out = []
    for i in range(0, len(points), 200):
        answer = actor.locate({"locations": [road(p) for p in points[i : i + 200]], "costing": "auto", "verbose": False})
        for (lat, lng), one in zip(points[i : i + 200], answer):
            found = [(e["correlated_lat"], e["correlated_lon"]) for e in one.get("edges") or []]
            out.append(min(((a, b, distance_m(lat, lng, a, b)) for a, b in found), key=lambda x: x[2], default=None))
    return out


def distance_m(a, b, c, d):
    return 111_195 * math.hypot(c - a, (d - b) * math.cos(math.radians(a)))


def matrix(actor, sources, targets):
    """Minuti di guida, None dove non c'è strada (isole minori: i traghetti sono esclusi)."""
    try:
        answer = actor.matrix({
            "sources": [road(p) for p in sources],
            "targets": [{"lat": a, "lon": b, "minimum_reachability": 200} for a, b in targets],
            "verbose": False, **AUTO,
        })
    except valhalla.ValhallaError:
        # un gruppo tutto su un'isola non collegata: si rifà punto per punto
        if len(sources) == 1:
            return [[None] * len(targets)]
        return [row for p in sources for row in matrix(actor, [p], targets)]
    return [[None if t is None else t / 60 for t in row] for row in answer["sources_to_targets"]["durations"]]


def interpolate(table, spot, rows, cols, lat, lng):
    """Stessa regola di roadMinutes (driveTimes.ts): media dei soli punti sulla stessa terra."""
    y, x = (lat - SOUTH) / STEP_LAT, (lng - WEST) / STEP_LNG
    r0, c0 = int(y), int(x)
    corners = []
    for r, c in ((r0, c0), (r0, c0 + 1), (r0 + 1, c0), (r0 + 1, c0 + 1)):
        weight = (1 - abs(y - r)) * (1 - abs(x - c))
        if 0 <= r < rows and 0 <= c < cols and weight > 0:
            land = tuple(table[:, r * cols + c] != NO_ROAD)
            if any(land):
                corners.append((weight, land, table[spot, r * cols + c]))
    corners.sort(key=lambda k: -k[0])
    same = [k for k in corners if k[1] == corners[0][1]]
    if not same or same[0][2] == NO_ROAD:
        return None
    return sum(k[0] * k[2] * UNIT_MIN for k in same) / sum(k[0] for k in same)


def main():
    pbf, work = sys.argv[1], sys.argv[2]
    os.makedirs(work, exist_ok=True)
    spots = public_spots()
    actor = build_actor(pbf, work)
    rows, cols = round((NORTH - SOUTH) / STEP_LAT) + 1, round((EAST - WEST) / STEP_LNG) + 1
    nodes = [(SOUTH + r * STEP_LAT, WEST + c * STEP_LNG) for r in range(rows) for c in range(cols)]
    near = snapped(actor, nodes)
    land = [i for i, n in enumerate(near) if n and n[2] <= MAX_SNAP_M]
    targets = [(s["lat"], s["lng"]) for s in spots]
    probe = matrix(actor, [near[i][:2] for i in land[:: len(land) // BATCH]], targets)
    for s, spot in enumerate(spots):
        if np.mean([row[s] is None for row in probe]) > 0.5:
            street = snapped(actor, [targets[s]])[0]
            if street and street[2] <= MAX_WALK_M:
                targets[s] = street[:2]
                print(f"{spot['slug']}: strada normale a {street[2]:.0f} m", flush=True)
    print(f"{len(spots)} spot pubblici, {len(land)} punti su strada su {len(nodes)}", flush=True)

    table = np.full((len(spots), rows * cols), NO_ROAD, dtype=np.uint8)
    for k in range(0, len(land), BATCH):
        part = land[k : k + BATCH]
        for i, row in zip(part, matrix(actor, [near[i][:2] for i in part], targets)):
            for s, minutes in enumerate(row):
                if minutes is not None:
                    table[s, i] = min(NO_ROAD - 1, round(minutes / UNIT_MIN))
    cut = [s["slug"] for i, s in enumerate(spots) if (table[i, land] == NO_ROAD).mean() > 0.5]
    print("spot non raggiungibili solo in auto da gran parte dell'isola:", cut, flush=True)

    # Verifica: punti a caso su strade vere, tabella contro percorso vero; e velocità in linea d'aria.
    rng = random.Random(1)
    picks = snapped(actor, [(rng.uniform(SOUTH, NORTH - 0.03), rng.uniform(WEST, EAST - 0.04)) for _ in range(300)])
    picks = [p[:2] for p in picks if p and p[2] < 3000]
    errors, speeds, wrong = [], [], 0
    for k in range(0, len(picks), BATCH):
        for (a, b), row in zip(picks[k : k + BATCH], matrix(actor, picks[k : k + BATCH], targets)):
            for s, minutes in enumerate(row):
                guess = interpolate(table, s, rows, cols, a, b)
                wrong += (minutes is None) != (guess is None)
                if minutes is None or guess is None:
                    continue
                errors.append(guess - minutes)
                if minutes > 10:
                    speeds.append(distance_m(a, b, *targets[s]) / 1000 / (minutes / 60))
    e = np.abs(errors)
    print(f"verifica su {len(picks)} punti: errore mediano {np.median(e):.1f} min, 90% entro {np.percentile(e, 90):.1f}, 99% entro {np.percentile(e, 99):.1f}, medio con segno {np.mean(errors):+.1f}; traghetto sì/no sbagliato {wrong} volte su {len(picks) * len(spots)}")
    print(f"velocità in linea d'aria: mediana {np.median(speeds):.0f} km/h, 10° percentile {np.percentile(speeds, 10):.0f}")
    for limit in (30, 60, 120):
        counts = [(table[:, i] * UNIT_MIN <= limit).sum() for i in land]
        print(f"entro {limit} min: mediana {np.median(counts):.0f} spot, senza nessuno spot {np.mean(np.array(counts) == 0) * 100:.0f}% dei punti")

    with open(OUT, "w") as f:
        json.dump({
            "osm": datetime.date.fromtimestamp(os.path.getmtime(pbf)).isoformat(),
            "lat0": SOUTH, "lng0": WEST, "stepLat": STEP_LAT, "stepLng": STEP_LNG,
            "rows": rows, "cols": cols, "unitMin": UNIT_MIN,
            "spots": {s["slug"]: base64.b64encode(table[i].tobytes()).decode() for i, s in enumerate(spots)},
        }, f, separators=(",", ":"))
    print("scritto", os.path.getsize(OUT) // 1024, "KB")


main()
