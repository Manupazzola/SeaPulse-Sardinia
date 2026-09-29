"""
Mappa satellitare "nostra", a costo zero anche per uso commerciale, da rigenerare
1-2 volte l'anno (vedi le note del progetto per le scelte e le licenze):

  sentinel  mosaico Sentinel-2 L2A (colori naturali, mediana di più scene estive con
            poche nuvole) -> tessere 512 px, zoom 6-13 (a zoom 13 = 9,5 m/px, nativo)
            Dati: Copernicus Sentinel (copia pubblica su AWS, senza account).
  ortho     Ortofoto costa 2022 della Regione Sardegna (8 cm, CC BY 4.0) dal suo WMS
            -> tessere 256 px WebP con trasparenza, zoom 14-17 solo dove esiste
            (fascia costiera), scaricate UNA volta e ripubblicate.

Le tessere sono file statici z/x/y.webp da pubblicare su Cloudflare Workers.

Uso:
  python pipeline/basemap.py sentinel --bbox W S E N --out dist/sat [--zmin 6 --zmax 13]
  python pipeline/basemap.py ortho    --bbox W S E N --out dist/coast [--zmin 13 --zsave 14 --zmax 16]
  python pipeline/basemap.py ortho-spots --spots spots.json --out dist/coast [--radius 0.02 --zmax 17]
"""

import argparse
import io
import json
import math
import os
import sys
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

import numpy as np
from PIL import Image

ORIGIN = 20037508.342789244  # metà lato del mondo in EPSG:3857 (m)
STAC = "https://earth-search.aws.element84.com/v1/search"
ORTHO_WMS = (
    "https://webgis.regione.sardegna.it/geoserverraster/ows?service=WMS&version=1.1.1"
    "&request=GetMap&layers=raster:Mosaico_Costa_2022&styles=&format=image/png"
    "&transparent=true&srs=EPSG:3857"
)
UA = {"User-Agent": "SeaPulse/1.0 (mappa satellitare, generazione annuale)"}


# --------------------------------------------------------------- geometria tessere

def tile_bounds(z, x, y):
    """(minx, miny, maxx, maxy) in EPSG:3857 della tessera XYZ."""
    size = 2 * ORIGIN / (2 ** z)
    return (-ORIGIN + x * size, ORIGIN - (y + 1) * size, -ORIGIN + (x + 1) * size, ORIGIN - y * size)


def lonlat_to_tile(lng, lat, z):
    n = 2 ** z
    x = int((lng + 180) / 360 * n)
    y = int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
    return max(0, min(n - 1, x)), max(0, min(n - 1, y))


def tiles_in_bbox(bbox, z):
    w, s, e, n = bbox
    x0, y1 = lonlat_to_tile(w, s, z)
    x1, y0 = lonlat_to_tile(e, n, z)
    return [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]


def save_tile(img, out, z, x, y, quality=82):
    path = os.path.join(out, str(z), str(x))
    os.makedirs(path, exist_ok=True)
    img.save(os.path.join(path, f"{y}.webp"), "WEBP", quality=quality, method=6)


# --------------------------------------------------------------------- Sentinel-2

def find_scenes(bbox, per_area=4, start="06-01", end="09-15", years=(2025, 2026), max_cloud=8):
    """Le scene estive migliori per ogni riquadro MGRS, su più date (mediana = niente nuvole/barche)."""
    w, s, e, n = bbox
    feats = []
    for year in years:
        q = {
            "collections": ["sentinel-2-l2a"],
            "bbox": [w, s, e, n],
            "datetime": f"{year}-{start}T00:00:00Z/{year}-{end}T23:59:59Z",
            "query": {"eo:cloud_cover": {"lt": max_cloud}, "s2:nodata_pixel_percentage": {"lt": 60}},
            "limit": 200,
        }
        req = urllib.request.Request(STAC, data=json.dumps(q).encode(), headers={**UA, "Content-Type": "application/json"})
        feats += json.load(urllib.request.urlopen(req, timeout=60))["features"]
    by_tile = {}
    for f in feats:
        by_tile.setdefault(f["properties"].get("grid:code") or f["properties"]["s2:mgrs_tile"], []).append(f)
    chosen = []
    for tile, fs in by_tile.items():
        fs.sort(key=lambda f: f["properties"]["eo:cloud_cover"])
        chosen += fs[:per_area]
    return chosen


class SceneReader:
    """Apre una sola volta ogni COG; per ogni tessera legge una vista riproiettata in EPSG:3857."""

    def __init__(self, scenes):
        import rasterio
        from rasterio.enums import Resampling

        self.rasterio, self.Resampling = rasterio, Resampling
        self.scenes = [(f["id"], tuple(f["bbox"]), rasterio.open(f["assets"]["visual"]["href"])) for f in scenes]

    def read(self, bounds3857, size):
        """(scene, 3, size, size) float32 con NaN dove la scena non copre."""
        from pyproj import Transformer
        from rasterio.transform import from_bounds
        from rasterio.vrt import WarpedVRT

        minx, miny, maxx, maxy = bounds3857
        to_ll = Transformer.from_crs("EPSG:3857", "EPSG:4326", always_xy=True)
        (w, s), (e, n) = to_ll.transform(minx, miny), to_ll.transform(maxx, maxy)
        transform = from_bounds(minx, miny, maxx, maxy, size, size)
        out = []
        for _id, bb, src in self.scenes:
            if bb[2] < w or bb[0] > e or bb[3] < s or bb[1] > n:
                continue
            with WarpedVRT(src, crs="EPSG:3857", transform=transform, width=size, height=size,
                           resampling=self.Resampling.bilinear, nodata=0) as vrt:
                a = vrt.read().astype("float32")
            a[:, (a.sum(axis=0) == 0)] = np.nan  # fuori dall'orbita o nodata
            out.append(a)
        return np.stack(out) if out else None


def tone(a):
    """Da Sentinel 'visual' (scuro sul mare) a un'immagine luminosa: gamma + piccola saturazione."""
    x = np.clip(a / 255.0, 0, 1) ** 0.72
    grey = x.mean(axis=0, keepdims=True)
    x = np.clip(grey + (x - grey) * 1.12, 0, 1)
    return (x * 255).astype("uint8")


def build_sentinel(bbox, out, zmin, zmax, per_area, workers):
    scenes = find_scenes(bbox, per_area=per_area)
    print(f"scene scelte: {len(scenes)} "
          f"({sorted({f['properties'].get('grid:code') or f['properties']['s2:mgrs_tile'] for f in scenes})})", flush=True)
    tiles = [(zmax, x, y) for x, y in tiles_in_bbox(bbox, zmax)]
    print(f"tessere allo zoom {zmax}: {len(tiles)}", flush=True)
    SIZE = 512
    zmax_imgs = {}

    # thread con un lettore per thread, non uno per tessera
    import threading
    local = threading.local()

    def one_t(t):
        z, x, y = t
        if not hasattr(local, "reader"):
            local.reader = SceneReader(scenes)
        stack = local.reader.read(tile_bounds(z, x, y), SIZE)
        if stack is None:
            return t, None
        with np.errstate(all="ignore"):
            med = np.nanmedian(stack, axis=0)
        return t, tone(np.nan_to_num(med, nan=0.0))

    t0 = time.time()
    done = 0
    with ThreadPoolExecutor(max_workers=workers) as ex:
        for fut in as_completed([ex.submit(one_t, t) for t in tiles]):
            (z, x, y), arr = fut.result()
            done += 1
            if arr is None:
                continue
            img = Image.fromarray(np.moveaxis(arr, 0, -1))
            zmax_imgs[(x, y)] = img
            save_tile(img, out, z, x, y)
            if done % 25 == 0:
                print(f"  z{zmax}: {done}/{len(tiles)} ({time.time() - t0:.0f}s)", flush=True)

    # zoom più bassi: dalle tessere del massimo per riduzione a metà (2x2 -> 1)
    current = zmax_imgs
    for z in range(zmax - 1, zmin - 1, -1):
        parents = {}
        for (x, y), img in current.items():
            parents.setdefault((x // 2, y // 2), []).append(((x % 2, y % 2), img))
        nxt = {}
        for (px, py), kids in parents.items():
            canvas = Image.new("RGB", (SIZE * 2, SIZE * 2), (0, 0, 0))
            for (dx, dy), img in kids:
                canvas.paste(img, (dx * SIZE, dy * SIZE))
            small = canvas.resize((SIZE, SIZE), Image.LANCZOS)
            nxt[(px, py)] = small
            save_tile(small, out, z, px, py)
        current = nxt
        print(f"  z{z}: {len(nxt)} tessere", flush=True)
    print(f"sentinel: fatto in {time.time() - t0:.0f}s", flush=True)


# -------------------------------------------------------------------------- ortofoto

def white_to_transparent(img):
    """Il WMS regionale dà bianco OPACO fuori dalla striscia costiera (ignora la trasparenza).
    Il bianco esteso diventa trasparente; schiuma o sabbia chiare isolate restano (apertura
    morfologica) e si toglie 1 px di sfumatura al bordo."""
    from scipy import ndimage

    a = np.asarray(img).copy()
    white = a[..., :3].min(axis=2) >= 250
    white = ndimage.binary_opening(white, structure=np.ones((7, 7), bool))
    white = ndimage.binary_dilation(white, iterations=2)
    a[white, 3] = 0
    return Image.fromarray(a, "RGBA")


def fetch_ortho(z, x, y, retries=8):
    """Una tessera dell'ortofoto. Il server regionale ogni tanto chiude la connessione o rallenta
    (soprattutto dagli IP dei runner di GitHub): molti tentativi con attese crescenti."""
    b = tile_bounds(z, x, y)
    url = f"{ORTHO_WMS}&bbox={b[0]},{b[1]},{b[2]},{b[3]}&width=256&height=256"
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
                data = r.read()
                ctype = r.headers.get("Content-Type", "")
            if not ctype.startswith("image/"):
                raise RuntimeError(data[:120].decode("utf-8", "replace"))
            return white_to_transparent(Image.open(io.BytesIO(data)).convert("RGBA"))
        except Exception:  # noqa: BLE001 — server lento o carico: nuovi tentativi
            if attempt == retries - 1:
                raise
            time.sleep(min(60, 3 * 2 ** attempt))


def build_ortho(bbox, out, zmin, zmax, workers, zsave=None):
    """Scende da `zmin` a `zmax` tenendo solo le tessere con immagine (la striscia costiera).
    Si salvano solo i livelli >= `zsave` (default zmin): i livelli più bassi servono solo a
    sapere dove guardare, senza scaricare né pubblicare migliaia di tessere vuote."""
    zsave = zmin if zsave is None else zsave
    t0 = time.time()
    seen = kept = 0
    alive = set(tiles_in_bbox(bbox, zmin))
    for z in range(zmin, zmax + 1):
        cand = sorted(alive)
        results = {}
        pending = list(cand)
        for round_no in range(4):  # i fallimenti si ritentano con calma, a un ritmo più basso
            failed = []
            with ThreadPoolExecutor(max_workers=max(1, workers // (round_no + 1))) as ex:
                futs = {ex.submit(fetch_ortho, z, x, y): (x, y) for x, y in pending}
                for fut in as_completed(futs):
                    xy = futs[fut]
                    seen += 1
                    try:
                        img = fut.result()
                    except Exception as e:  # noqa: BLE001
                        failed.append(xy)
                        print(f"    fallita {z}/{xy[0]}/{xy[1]}: {type(e).__name__}", flush=True)
                        continue
                    if (np.asarray(img)[..., 3] > 0).mean() > 0.005:
                        results[xy] = img
            if not failed:
                break
            pending = failed
            print(f"  z{z}: {len(failed)} tessere fallite, nuovo giro tra 60 s", flush=True)
            time.sleep(60)
        if failed:
            # meglio fermarsi che pubblicare una mappa con buchi che sembrano "niente foto qui"
            raise RuntimeError(f"z{z}: {len(failed)} tessere non scaricabili dopo 4 giri")
        if z >= zsave:
            for (x, y), img in results.items():
                save_tile(img, out, z, x, y, quality=80)
                kept += 1
        print(f"  z{z}: {len(cand)} controllate, {len(results)} con immagine"
              f"{'' if z >= zsave else ' (non salvate)'} ({time.time() - t0:.0f}s)", flush=True)
        alive = {(2 * x + dx, 2 * y + dy) for (x, y) in results for dx in (0, 1) for dy in (0, 1)}
    print(f"ortofoto: {kept} tessere salvate, {seen} richieste, {time.time() - t0:.0f}s", flush=True)


def build_ortho_spots(spots, out, radius_deg, zmax, workers):
    """Massimo dettaglio (zmax) solo attorno agli spot: un riquadro di ±radius_deg attorno a ciascuno."""
    for i, (lng, lat) in enumerate(spots):
        r_lng = radius_deg / max(math.cos(math.radians(lat)), 0.2)
        print(f"spot {i + 1}/{len(spots)}: {lat:.4f}, {lng:.4f}", flush=True)
        build_ortho((lng - r_lng, lat - radius_deg, lng + r_lng, lat + radius_deg), out, 13, zmax, workers, zsave=zmax)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("what", choices=["sentinel", "ortho", "ortho-spots"])
    p.add_argument("--bbox", nargs=4, type=float, metavar=("W", "S", "E", "N"))
    p.add_argument("--zsave", type=int, help="ortho: primo livello da salvare (sotto si controlla soltanto)")
    p.add_argument("--spots", help="ortho-spots: file JSON [{lat, lng}, ...]")
    p.add_argument("--radius", type=float, default=0.02, help="ortho-spots: raggio in gradi di latitudine")
    p.add_argument("--out", required=True)
    p.add_argument("--zmin", type=int)
    p.add_argument("--zmax", type=int)
    p.add_argument("--scenes", type=int, default=4, help="scene per riquadro MGRS (mediana)")
    p.add_argument("--workers", type=int, default=6)
    a = p.parse_args()
    if a.what == "ortho-spots":
        spots = [(x["lng"], x["lat"]) for x in json.load(open(a.spots))]
        build_ortho_spots(spots, a.out, a.radius, a.zmax or 17, a.workers)
        return
    if not a.bbox:
        p.error("--bbox obbligatorio")
    if a.what == "sentinel":
        build_sentinel(a.bbox, a.out, a.zmin or 5, a.zmax or 13, a.scenes, a.workers)
    else:
        build_ortho(a.bbox, a.out, a.zmin or 14, a.zmax or 15, a.workers, a.zsave)


if __name__ == "__main__":
    sys.exit(main())
