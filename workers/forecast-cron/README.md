# Sveglia della pipeline previsioni

Cloudflare Worker (piano gratuito) che avvia `forecast-pipeline.yml` in orario, al posto del cron
di GitHub Actions che parte con ore di ritardo. Il cron di GitHub resta come riserva.

Messa in opera, una volta sola:

1. GitHub → Settings → Developer settings → Fine-grained tokens → nuovo token: solo la repo della
   pipeline, permesso **Actions: Read and write**, nient'altro. Annotare la scadenza.
2. Da questa cartella:
   ```
   npx wrangler deploy
   npx wrangler secret put GITHUB_TOKEN
   ```
3. Controllo: Cloudflare → Workers → `seapulse-forecast-cron` → Logs dopo il primo orario, e su
   GitHub un giro "workflow_dispatch" partito alle 08:17 o 20:17 UTC.

Se il token scade, i giri tornano a dipendere dal cron di GitHub: più tardi, ma non si fermano.
