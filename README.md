# SeaPulse

SeaPulse tells surfers in Sardinia whether it is worth going in the water: for 80 spots around the island, it turns open weather and ocean forecasts into an hourly green / yellow / red rating, one for beginners and one for experienced surfers. Kayak and SUP support is in development.

It is a map-based web app (PWA) with the interface in Italian.

**Live demo:** [seapulse.it](https://seapulse.it) (still in testing, interface in Italian)

![Map of Sardinia: the surf spots and the forecast wave height offshore](docs/screenshot-map.jpg)

![Spot detail for Poetto: Beginner and Surfer ratings, wave, wind, energy, water temperature and best windows](docs/screenshot-spot.jpg)

## Why I built it

I worked as a surf and kayak instructor and as a lifeguard. Deciding whether to go out means reading wave height, period, wind speed and direction together, and knowing how each spot reacts to them. That is hard, especially for beginners. SeaPulse does that reading for you, spot by spot. The safety thresholds come from my experience as an instructor.

## Features

### Working today

- **80 surf spots** on a satellite map of Sardinia. Each spot has two ratings for every hour: **Beginner** and **Surfer**. Users never have to pick a level.
- **7-day forecast** with an hourly slider. Data is computed in UTC and shown in Italian time.
- **Map layers**: wind and waves (colour fields, arrows and values) over the western Mediterranean. Clouds and rain around Sardinia are available to signed-in users.
- **Spot detail**: effective wave height at the spot, swell period, wind relative to the coast (onshore / cross-shore / offshore), sea state (glassy to choppy), wave energy in kJ, water temperature, a wetsuit suggestion, and a one-line summary.
- **Best windows**: blocks of at least 2 hours of good conditions in daylight, over the next 7 days.
- **Thunderstorm and heavy-rain alerts**. They only inform: they never change a rating.
- **Forecast reliability and model agreement**: a reliability label (high under 24 h, medium up to 72 h, low after that) and whether the weather models agree for that hour. If data is stale or missing it shows "—" and a warning. It never invents a value or a colour.
- **"Spot migliori" (best spots)**: is it worth leaving now, from here? Spots ranked by driving time, arrival time, conditions and daylight left; at night, a plan for sunrise. Driving times come from a precomputed OpenStreetMap table, so the user's position never leaves the device.
- **Accounts** (email or Google, through Supabase Auth): favourite spots, a session diary, public reviews (anonymous option, hidden after 3 reports, a "verified on site" badge when the GPS is within 2 km; coordinates are never stored).
- **Push notifications** on favourite spots: a message when a green or yellow window of at least 2 daylight hours opens in the next 3 days, and another one if it is cancelled (Web Push with VAPID, sent by the forecast pipeline).
- **"How we calculate" page** (`/come-calcoliamo`): thresholds and weights are read live from the database, never copied by hand.
- **Data sources and licences page** (`/fonti`). Every source is credited in the app.

### In development

- **Kayak and SUP**: the risk engine exists and is tested (`src/lib/engine/computeKayakRisk.ts`) but is not shown in the interface yet.
- **Calibration with real sessions**: some safety constants are provisional (for example, the share of wind sea that reaches one spot is based on a single observation). An admin-only diary (`/admin/diario`) compares forecasts with what I see in the water. A separate step compares forecasts with airport METAR stations and a Copernicus buoy.
- **Per-spot shielding from reanalysis**: a table computed from 2021–2023 Copernicus wave reanalysis (`scripts/shielding/asinara_analysis.py`) is in the database but the engine does not use it yet.
- **English interface**: every string goes through `t()` and an English draft exists (`src/lib/i18n/en.ts`). It is not enabled yet.
- **Webcams** for each spot: not started.

## How it works

```mermaid
flowchart LR
    subgraph Sources["Open data"]
        A["ICON-2I (ItaliaMeteo)<br/>ICON-EU (DWD)<br/>ECMWF IFS"]
        B["Copernicus Marine<br/>Mediterranean waves,<br/>currents, sea temperature"]
    end
    subgraph GHA["GitHub Actions, twice a day"]
        C["pipeline/weather.py<br/>GRIB2 decoding (eccodes)"]
        D["pipeline/marine.py<br/>copernicusmarine toolbox"]
        E["scripts/forecast/run.mts<br/>risk engine (TypeScript)"]
    end
    subgraph SB["Supabase"]
        F[("Postgres<br/>forecasts, ratings,<br/>spots, thresholds")]
        G[("Storage<br/>map grids as JSON")]
    end
    H["Next.js on Vercel<br/>/api/grid/*"]
    I["Browser<br/>MapLibre GL"]
    A --> C --> E
    B --> D --> E
    E --> F
    E --> G --> H --> I
    F --> I
```

**1. Collect.** A GitHub Actions workflow (`.github/workflows/forecast-pipeline.yml`) runs twice a day, from 08:15 and 20:15 UTC, after the 00 and 12 UTC model runs are published. A small Cloudflare Worker (`workers/forecast-cron`) starts it on time, GitHub's own (often late) schedule is the backup, and a gate skips calls whose slot already has a good run. Python scripts download and decode the data and write one hourly series per point:

| Data | Source | Resolution | Hours |
|---|---|---|---|
| Wind, clouds, rain, air temperature, weather code | ICON-2I (Agenzia ItaliaMeteo-ARPAE) | ~2 km | 0–72 |
| Same | ICON-EU (DWD) | ~7 km | 72–120 |
| Same | ECMWF IFS open data | ~25 km | 120–192 |
| Total waves, primary swell, wind sea | Copernicus Marine `cmems_mod_med_wav_anfc_4.2km_PT1H-i` | ~4.2 km | up to 192 |
| Surface currents, sea temperature | Copernicus Marine Mediterranean physics | ~4.2 km | up to 192 |
| Wave height for model agreement only | ECMWF WAM | ~25 km | |

Steps of 3 or 6 hours are interpolated to hourly values. If a point falls on land, the nearest sea point within about 15 km is used; otherwise the value stays empty.

**2. Rate.** `scripts/forecast/run.mts` feeds the series into the risk engine (`src/lib/engine/`, pure functions, each with its own tests). For each spot and each hour:

1. Swell coming from outside the spot's exposure window counts as zero.
2. The remaining swell is multiplied by a **coverage factor** for its direction: 72 factors, one every 5°, derived from the coastline around the spot and interpolated on the circle (`swellCoverage.ts`).
3. Wind sea is added for spots where it matters, and the height is adjusted for the bottom type (sand 1.0 to rock 1.4, `bottomMultiplier.ts`).
4. Four variables get a colour from thresholds stored in the database (`thresholds` table): **wind** (with separate bands for onshore, cross-shore and offshore, from the angle between wind and coast), **wave height** (different bands for Beginner and Surfer), **wave quality** (wind sea / swell ratio) and **period**.
5. A weighted score gives the final colour, and some variables can veto it to red (`score.ts`). A flat sea or a period under 5 s is always red, but it is labelled "nothing to surf", not "dangerous".

The engine also computes wave energy (15 × H² × T, warning from 1000 kJ), sea state (wind speed against wave speed) and best windows. Results go to Postgres (`forecast_risk`, `spot_forecast_derived`). Map grids go to Supabase Storage as compact JSON: values are packed as scaled integers on a 0.3° grid, and -1 marks a missing value.

**3. Check.** The pipeline only pings a dead man's switch (healthchecks.io) if the data passes sanity checks: fresh model runs, at least 120 hours, at least 90% of values present, physical limits (`src/lib/pipeline/healthCheck.ts`). If the ping does not arrive, I get an email. The last steps keep a daily summary per spot, delete old hourly rows, and send push notifications.

**4. Show.** The Next.js app reads spots and ratings from Supabase and the grids from `/api/grid/*`. MapLibre draws the wind and wave fields as images on the map. The basemap is my own: a cloud-free Sentinel-2 mosaic plus the 2022 coastal orthophoto from Regione Sardegna (8 cm, CC BY 4.0), cut into tiles by `pipeline/basemap.py` and served as static files from Cloudflare Workers.

## Tech stack

- **Frontend**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, MapLibre GL 5
- **Backend**: Supabase (Postgres with Row Level Security, Auth, Storage), Next.js route handlers on Vercel
- **Data pipeline**: Python 3.12 (eccodes, NumPy, copernicusmarine, xarray), TypeScript scripts run with `tsx`, GitHub Actions
- **Maps**: Sentinel-2 L2A (via the Earth Search STAC API), Regione Sardegna WMS, tiles on Cloudflare Workers, OpenStreetMap coastline
- **Other**: Web Push (`web-push`), Sentry (EU region, errors only), Umami (cookie-free analytics), Vitest

## Getting started

### Requirements

- Node.js 24 (the CI uses 24) and npm
- A Supabase project (the free plan is enough)
- To run the forecast pipeline: Python 3.12 and a free [Copernicus Marine](https://marine.copernicus.eu) account

### Run the app

```bash
git clone https://github.com/Manupazzola/SeaPulse-Sardinia.git
cd SeaPulse-Sardinia
npm ci
cp .env.example .env.local   # then fill in the Supabase URL and keys
npm run dev                  # http://localhost:3000
```

`NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are required: without them the home page stops with "Missing required environment variable". All variables are listed in [`.env.example`](.env.example).

Other commands:

```bash
npm test         # Vitest, 855 tests
npm run lint     # ESLint
npm run build    # production build
```

### Set up the database

Run the SQL files in the Supabase SQL Editor in this order (migration `0006` needs grid cells created by the seed):

1. `supabase/migrations/0001` to `0005`
2. `supabase/seed.sql` (thresholds, weights, the first 10 spots)
3. `supabase/migrations/0006` to `0031`

The other spots come from one text file per spot in `data/spots/` (the directional coverage factors are in `data/coverage/`). Check them, then write them to your database:

```bash
npx tsx scripts/add-spot.mts                                   # check only, no database
npx tsx --env-file=.env.local scripts/add-spot.mts --scrivi    # write
```

### Fill it with forecasts

Without a pipeline run the map loads, but the app says that no data is available and shows no ratings. These are the same steps the GitHub workflow runs:

```bash
pip install -r pipeline/requirements.txt
npx tsx --env-file=.env.local scripts/forecast/points.mts points.json stations.json
python pipeline/weather.py points.json weather.json
python pipeline/marine.py points.json marine.json      # export COPERNICUSMARINE_USERNAME/PASSWORD first
NODE_OPTIONS=--conditions=react-server npx tsx --env-file=.env.local scripts/forecast/run.mts weather.json marine.json
```

Map grids older than 36 hours count as stale, so the pipeline has to run regularly. For that, fork the repository and set the secrets listed at the end of `.env.example`.

## Technical challenges and what I learned

- **Merging forecast models with different grids and time steps.** No single open model covers 7 days at high resolution. The pipeline uses ICON-2I for the first 3 days, ICON-EU next and ECMWF last. It decodes GRIB2 files directly and interpolates 3–6 hour steps to hourly values. Rain is spread over the interval instead of interpolated, because it is a total, not an instant value. The ECMWF mirrors (Google Cloud, AWS, ECMWF) rate-limit shared GitHub IPs, so each file falls back to the next mirror.
- **From offshore swell to what breaks on the beach.** The same offshore swell can reach one beach almost intact and leave the next bay flat, depending on where it comes from. Each spot has a 72-value directional coverage table, interpolated on the circle so that 355° and 0° stay continuous. Wind is classified by its angle to the coast (onshore under 40°, offshore over 140°), and each class has its own thresholds.
- **Never showing fake data.** A missing input makes the hour "missing", not green (`inputValidity.ts`). Map grids use -1 for no data, and the renderer leaves those pixels empty. Points that fall on land take the nearest sea value only within 15 km. A health check stops bad runs before they reach users. The project has 766 tests. Regression cases for single spots (`realCases.test.ts`) fail if a change to thresholds, shielding or bottom type changes a known result.
- **Building my own basemap at zero cost.** I wanted satellite imagery that stays free even for commercial use. I built a cloud-free Sentinel-2 summer mosaic (median of several scenes) for zoom 6–13 and the Regione Sardegna 8 cm orthophoto for zoom 14–17 along the coast. I checked the orthophoto licence in writing with the Region. The tiles are WebP files served as static assets from Cloudflare, so there is no tile server to run.

## Roadmap

- Calibrate the provisional constants with logged sessions in the water (wind-sea factor, per-spot wind limits, minimum swell size for spots that only work when it is big).
- Let the engine read the per-spot shielding table from the reanalysis, with a fallback to the current factors.
- Show the kayak and SUP ratings (best window, time to return to shore).
- Webcam links for each spot.
- Privacy policy and legal disclaimer before the public launch, then an English interface.

## How I built it

I built SeaPulse with Claude Code, Anthropic's AI coding assistant, as a pair programmer. Most commits are co-authored with it, and GitHub shows this on each commit.

My part:

- **Product and safety rules.** I decide what the app does and what it must never do. Safety information is never behind a login, and a missing value is shown as "—", never as a colour. The wind, wave and period thresholds come from my experience as an instructor, and every constant that affects safety needs my approval.
- **Spot data.** I prepared the data for each spot: position, coast orientation, swell window and bottom type. For the research I also used Claude, and I checked the results against public sources and satellite imagery.
- **Data, licences and costs.** I chose open data that also allows commercial use and services with free plans, and I confirmed the orthophoto licence in writing with Regione Sardegna.
- **Real-world testing.** I test the app on my phone and log my real sessions in an admin-only calibration diary, to compare what I see in the water with the forecast.

Claude Code wrote most of the code, the tests and the pipeline scripts from my requirements, and proposed technical solutions that I reviewed before they went into production.

## Author

**Emanuele Pazzola**, Computer Engineering student at the University of Sassari.
[LinkedIn](https://www.linkedin.com/in/emanuele-pazzola/)
