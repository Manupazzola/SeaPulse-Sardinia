/**
 * Genera le icone "maskable" per Android dal logo dell'autore
 * (`COSE DA UMANO/SeaPulse logo/SVG/icona-app-1024.svg`).
 *
 * Android ritaglia l'icona con una sagoma sua (cerchio, quadrato stondato…):
 * tutto ciò che conta deve stare nel cerchio centrale di raggio 40% del lato.
 * Nel logo l'onda arriva al 42,8% dal centro, quindi qui il fondo blu riempie
 * tutto il quadrato (niente angoli trasparenti) e l'onda viene ridotta a
 * MARK_SCALE attorno al centro: il punto più lontano scende al 34%.
 *
 * Uso: node scripts/build-maskable-icons.mjs
 * (`sharp` arriva con Next.js; non è una dipendenza diretta del progetto.)
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const MARK_SCALE = 0.8;
const SIZES = [192, 512];

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(root, "COSE DA UMANO", "SeaPulse logo", "SVG", "icona-app-1024.svg");

const svg = await readFile(source, "utf8");
const pick = (re, what) => {
  const m = svg.match(re);
  if (!m) throw new Error(`Nel logo non trovo ${what}: il file è cambiato?`);
  return m[0];
};
const rect = pick(/<rect\b[^>]*>(<\/rect>)?/, "il fondo (<rect>)");
const wave = pick(/<path\b[^>]*>(<\/path>)?/, "l'onda (<path>)");
const dot = pick(/<circle\b[^>]*>(<\/circle>)?/, "il punto (<circle>)");

const maskable =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${rect}` +
  `<g transform="translate(50 50) scale(${MARK_SCALE}) translate(-50 -50)">${wave}${dot}</g></svg>`;

for (const size of SIZES) {
  const out = path.join(root, "public", "icons", `icon-maskable-${size}.png`);
  await sharp(Buffer.from(maskable), { density: 72 * (size / 100) * 4 })
    .resize(size, size)
    .flatten({ background: "#10262f" })
    .png({ compressionLevel: 9 })
    .toFile(out);
  console.log(`scritto ${path.relative(root, out)}`);
}
