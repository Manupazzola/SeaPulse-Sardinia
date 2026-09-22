-- Corretto al contrario nella migrazione precedente: i punti "sulla
-- terraferma" (entroterra) devono mostrare la temperatura dell'ARIA, quelli
-- "sull'acqua" (al largo) la temperatura del MARE — non il viceversa.
-- Nessun nuovo fetch: il cron scarica sempre sia forecast_cache_marine sia
-- forecast_cache_wind per ogni cella, i dati per entrambe le direzioni ci
-- sono già.
update temperature_points set measure = 'aria'
  where slug in ('sotto-porto-torres', 'sotto-badesi', 'est-aglientu');

update temperature_points set measure = 'acqua'
  where slug in ('largo-porto-torres', 'largo-isola-rossa', 'largo-santa-teresa');
