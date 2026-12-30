/**
 * Sveglia della pipeline previsioni (Cloudflare Worker, piano gratuito, nessuna carta).
 *
 * Il cron di GitHub Actions parte con ore di ritardo; un workflow_dispatch parte subito.
 * Questo Worker lo manda all'inizio di ogni turno e di nuovo 90 minuti dopo: con
 * `only_if_needed` la seconda chiamata lavora solo se la prima non è andata a buon fine.
 *
 * Segreto: GITHUB_TOKEN, token "fine-grained" limitato alla sola repo della pipeline con il solo
 * permesso Actions: Read and write. Messa in opera: README.md di questa cartella.
 */
const WAITS_MS = [0, 5_000, 20_000];

export async function wake(env, { fetch: send = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let last = "";
  for (const wait of WAITS_MS) {
    if (wait > 0) await sleep(wait);
    try {
      const res = await send(`https://api.github.com/repos/${env.REPO}/actions/workflows/forecast-pipeline.yml/dispatches`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.GITHUB_TOKEN}`,
          Accept: "application/vnd.github+json",
          "User-Agent": "forecast-cron",
          "X-GitHub-Api-Version": "2022-11-28",
        },
        body: JSON.stringify({ ref: "main", inputs: { target: "prod", only_if_needed: "true" } }),
      });
      if (res.ok) return;
      last = `HTTP ${res.status}`;
      // token scaduto o permessi sbagliati: riprovare non serve
      if (res.status < 500 && res.status !== 429) break;
    } catch (err) {
      last = String(err);
    }
  }
  throw new Error(`pipeline non avviata: ${last}`);
}

const worker = {
  scheduled: (_event, env) => wake(env),
};
export default worker;
