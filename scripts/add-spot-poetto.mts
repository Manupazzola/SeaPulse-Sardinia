/**
 * Inserisce lo spot Poetto (stessi dati di supabase/migrations/0015_spot_poetto.sql).
 * Solo dati, nessuna modifica allo schema; si può rilanciare (upsert).
 *
 * Uso: npx tsx --env-file=.env.development.local scripts/add-spot-poetto.mts
 * (produzione: SEAPULSE_ALLOW_PROD=1 e --env-file=.env.local; vedi scripts/lib/supabaseTarget.ts)
 */
import { createClient } from "@supabase/supabase-js";
import { assertSafeTarget } from "./lib/supabaseTarget";

assertSafeTarget();

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const cell = await supabase
  .from("grid_cells")
  .upsert({ lat: 39.2, lng: 9.2 }, { onConflict: "lat,lng" })
  .select("id")
  .single();
if (cell.error || !cell.data) throw new Error(`cella: ${cell.error?.message}`);

const spot = await supabase
  .from("spots")
  .upsert(
    {
      slug: "poetto",
      name: "Poetto",
      lat: 39.2051,
      lng: 9.1668,
      bearing_deg: 160,
      swell_window_label: "E-S",
      swell_window_min_deg: 90,
      swell_window_max_deg: 180,
      swell_window_wraps: false,
      bottom_type: "sabbia",
      visibility: "pubblico",
      notes:
        "Beach break facile con molti picchi. Onde fino a circa 2-2,5 m. Affollato in estate e nei weekend. Dopo i ripascimenti segnalata corrente laterale. Vento favorevole da NW (offshore); Scirocco e Libeccio al traverso",
      has_asinara_shielding: false,
      macro_zone: "sud",
      grid_cell_id: cell.data.id,
    },
    { onConflict: "slug" },
  )
  .select("id, slug, grid_cell_id")
  .single();
if (spot.error) throw new Error(`spot: ${spot.error.message}`);
console.log("OK", spot.data);
