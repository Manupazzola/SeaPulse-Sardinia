"""
Genera public/coastline.json: maschera terra/mare per il livello onde a macchie
(MapView): tutto ciò che è dentro questi anelli è terra. Due fonti, mai sovrapposte
(la mappa conta gli attraversamenti: due anelli uno sull'altro si annullerebbero):

  - AREA VICINA (SKY_BOUNDS, attorno alla Sardegna): Sardegna, Corsica e isole
    minori da OpenStreetMap (ODbL), semplificate a ~45 m. Sono i primi `osm` anelli.
  - RESTO DELL'AREA LARGA (GRID_BOUNDS, Mediterraneo occidentale): terre e isole
    da Natural Earth 1:10m (pubblico dominio), semplificate a ~150 m, ritagliate
    FUORI dall'area vicina. Più grossolane (errori fino a ~1 km): lì la mappa si
    guarda da lontano.

Uso:  python3 scripts/build-coastline.py              (riscarica tutto)
      python3 scripts/build-coastline.py --reuse-osm  (tiene gli anelli OSM del file
                                                       esistente, riscarica solo Natural Earth)
(richiede rete verso overpass-api.de e raw.githubusercontent.com; solo stdlib)
"""

import json
import math
import os
import sys
import urllib.parse
import urllib.request

# Area vicina: stessa di SKY_BOUNDS in src/lib/home/weatherGrid.ts (lng/lat min, max).
BOUNDS = (7.2, 38.1, 10.5, 42.0)
# Area larga: stessa di GRID_BOUNDS in src/lib/home/weatherGrid.ts.
WIDE_BOUNDS = (0.3, 36.6, 15.6, 43.2)
TOLERANCE_M = 45.0
NE_TOLERANCE_M = 150.0
NE_BASE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/"
NE_FILES = ("ne_10m_land.geojson", "ne_10m_minor_islands.geojson")
MIN_AREA_KM2 = 0.02  # scogli più piccoli: invisibili a qualunque zoom utile
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "coastline.json")

QUERY = (
    "[out:json][timeout:280];("
    f'relation["place"~"^(island|islet)$"]({BOUNDS[1]},{BOUNDS[0]},{BOUNDS[3]},{BOUNDS[2]});'
    f'way["place"~"^(island|islet)$"]({BOUNDS[1]},{BOUNDS[0]},{BOUNDS[3]},{BOUNDS[2]});'
    ");out geom;"
)


def fetch():
    req = urllib.request.Request(
        "https://overpass-api.de/api/interpreter",
        data=urllib.parse.urlencode({"data": QUERY}).encode(),
        headers={"User-Agent": "SeaPulse/1.0 (coastline mask)", "Accept": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=300) as r:
        return json.load(r)


def assemble(ways):
    """Unisce i tratti di costa di una relazione in anelli chiusi."""
    ways = [[(p["lon"], p["lat"]) for p in w] for w in ways if len(w) > 1]
    rings = []
    while ways:
        cur = ways.pop(0)
        changed = True
        while cur[0] != cur[-1] and changed:
            changed = False
            for i, w in enumerate(ways):
                if w[0] == cur[-1]:
                    cur = cur + w[1:]
                elif w[-1] == cur[-1]:
                    cur = cur + w[::-1][1:]
                elif w[-1] == cur[0]:
                    cur = w + cur[1:]
                elif w[0] == cur[0]:
                    cur = w[::-1] + cur[1:]
                else:
                    continue
                ways.pop(i)
                changed = True
                break
        if cur[0] == cur[-1] and len(cur) >= 4:
            rings.append(cur)
    return rings


def douglas_peucker(pts, tol_m):
    if len(pts) < 3:
        return pts
    lat0 = math.radians(sum(p[1] for p in pts) / len(pts))
    xy = [(p[0] * 111320 * math.cos(lat0), p[1] * 110540) for p in pts]
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        ax, ay = xy[a]
        bx, by = xy[b]
        dx, dy = bx - ax, by - ay
        length = math.hypot(dx, dy)
        best, best_i = -1.0, -1
        for i in range(a + 1, b):
            px, py = xy[i]
            d = abs(dy * px - dx * py + bx * ay - by * ax) / length if length > 1e-6 else math.hypot(px - ax, py - ay)
            if d > best:
                best, best_i = d, i
        if best > tol_m:
            keep[best_i] = True
            stack += [(a, best_i), (best_i, b)]
    return [p for p, k in zip(pts, keep) if k]


def clip_to_box(ring, xmin, ymin, xmax, ymax):
    """Sutherland–Hodgman: ritaglia l'anello sul rettangolo (serve per la Corsica)."""

    def edge(pts, inside, inter):
        out = []
        for i in range(len(pts)):
            cur, prev = pts[i], pts[i - 1]
            if inside(cur):
                if not inside(prev):
                    out.append(inter(prev, cur))
                out.append(cur)
            elif inside(prev):
                out.append(inter(prev, cur))
        return out

    def at_x(x):
        return lambda p, q: (x, p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0]))

    def at_y(y):
        return lambda p, q: (p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]), y)

    pts = ring[:-1]
    for inside, inter in [
        (lambda p: p[0] >= xmin, at_x(xmin)),
        (lambda p: p[0] <= xmax, at_x(xmax)),
        (lambda p: p[1] >= ymin, at_y(ymin)),
        (lambda p: p[1] <= ymax, at_y(ymax)),
    ]:
        if not pts:
            break
        pts = edge(pts, inside, inter)
    return pts + [pts[0]] if len(pts) >= 3 else None


def area_km2(ring):
    lat0 = math.radians(sum(p[1] for p in ring) / len(ring))
    s = 0.0
    for i in range(len(ring) - 1):
        x1, y1 = ring[i][0] * 111.32 * math.cos(lat0), ring[i][1] * 110.54
        x2, y2 = ring[i + 1][0] * 111.32 * math.cos(lat0), ring[i + 1][1] * 110.54
        s += x1 * y2 - x2 * y1
    return abs(s) / 2


def osm_rings():
    data = fetch()
    rings = []
    for e in data["elements"]:
        if e["type"] == "relation":
            outers = [m["geometry"] for m in e["members"] if m.get("role") == "outer" and m["type"] == "way" and "geometry" in m]
            found = assemble(outers)
        else:
            g = e.get("geometry", [])
            closed = g and (g[0]["lon"], g[0]["lat"]) == (g[-1]["lon"], g[-1]["lat"])
            found = [[(p["lon"], p["lat"]) for p in g]] if closed else []
        for r in found:
            c = clip_to_box(r, BOUNDS[0] - 0.05, BOUNDS[1] - 0.05, BOUNDS[2] + 0.05, BOUNDS[3] + 0.05)
            if not c or area_km2(c) < MIN_AREA_KM2:
                continue
            s = douglas_peucker(c, TOLERANCE_M)
            if len(s) >= 4:
                rings.append([[round(x, 4), round(y, 4)] for x, y in s])

    # la stessa isola può arrivare sia come way sia come relation
    seen, uniq = set(), []
    for r in sorted(rings, key=len, reverse=True):
        k = (r[0][0], r[0][1], len(r))
        if k not in seen:
            seen.add(k)
            uniq.append(r)
    return uniq


def natural_earth_rings():
    """Terre di Natural Earth nell'area larga, ESCLUSA l'area vicina (già coperta da OSM):
    quattro fasce attorno al riquadro vicino, che non si sovrappongono tra loro."""
    w, s, e, n = WIDE_BOUNDS
    nw, ns, ne_, nn = BOUNDS[0] - 0.05, BOUNDS[1] - 0.05, BOUNDS[2] + 0.05, BOUNDS[3] + 0.05
    strips = [
        (w, nn, e, n),  # nord (tutta la larghezza)
        (w, s, e, ns),  # sud (tutta la larghezza)
        (w, ns, nw, nn),  # ovest, alla latitudine dell'area vicina
        (ne_, ns, e, nn),  # est
    ]
    rings = []
    for name in NE_FILES:
        req = urllib.request.Request(NE_BASE + name, headers={"User-Agent": "SeaPulse/1.0 (coastline mask)"})
        with urllib.request.urlopen(req, timeout=300) as r:
            data = json.load(r)
        for f in data["features"]:
            g = f["geometry"]
            polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
            for poly in polys:
                outer = [(p[0], p[1]) for p in poly[0]]  # i buchi (laghi) non servono
                xs, ys = [p[0] for p in outer], [p[1] for p in outer]
                if max(xs) < w or min(xs) > e or max(ys) < s or min(ys) > n:
                    continue
                for x0, y0, x1, y1 in strips:
                    c = clip_to_box(outer, x0, y0, x1, y1)
                    if not c or area_km2(c) < MIN_AREA_KM2:
                        continue
                    simple = douglas_peucker(c, NE_TOLERANCE_M)
                    if len(simple) >= 4:
                        rings.append([[round(x, 4), round(y, 4)] for x, y in simple])
    return sorted(rings, key=len, reverse=True)


def main():
    if "--reuse-osm" in sys.argv:
        old = json.load(open(OUT))
        osm = old["rings"][: old.get("osm", len(old["rings"]))]
    else:
        osm = osm_rings()
    far = natural_earth_rings()
    with open(OUT, "w") as f:
        json.dump(
            {
                "source": "© OpenStreetMap contributors (ODbL), ~45 m, attorno alla Sardegna; Natural Earth 1:10m (pubblico dominio), ~150 m, altrove",
                "osm": len(osm),
                "rings": osm + far,
            },
            f,
            separators=(",", ":"),
        )
    points = lambda rs: sum(len(r) for r in rs)
    print(f"{len(osm)} anelli OSM ({points(osm)} punti) + {len(far)} Natural Earth ({points(far)} punti) → {os.path.getsize(OUT)} byte")


if __name__ == "__main__":
    main()
