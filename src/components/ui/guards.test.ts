import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { RISK_SYMBOL } from "./RiskDot";

/**
 * Guardie del design S2 sui componenti dell'interfaccia (home + componenti
 * base): nessun testo per l'utente scritto nel codice (va nel catalogo
 * `src/lib/i18n/it.ts`, così l'inglese costa poco) e nessuna misura di testo
 * a mano (va nella scala tipografica di `globals.css`).
 * Fuori, per ora: glossario, crediti, "Come calcoliamo" e il diario admin.
 */
const ROOT = join(__dirname, "..", "..");
const FILES = [
  ...["components/home", "components/ui"].flatMap((dir) =>
    readdirSync(join(ROOT, dir))
      .filter((f) => f.endsWith(".tsx"))
      .map((f) => join(dir, f)),
  ),
  "app/page.tsx",
];

/** Attributi JSX che l'utente legge o sente (lettore di schermo). */
const TEXT_ATTRIBUTES = new Set(["aria-label", "title", "placeholder", "alt", "label", "subtitle", "hint", "context"]);

/** Ha almeno due lettere di fila: "kt", "m" o "—" da soli non sono frasi da tradurre. */
const hasWords = (text: string) => /\p{L}{2,}/u.test(text);
/** Unità di misura e simboli uguali in tutte le lingue. */
const UNIVERSAL = new Set(["kt", "kJ", "mm", "°C"]);

function hardcodedTexts(file: string): string[] {
  const source = ts.createSourceFile(file, readFileSync(join(ROOT, file), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node)) {
      const text = node.getText().trim();
      if (hasWords(text) && !UNIVERSAL.has(text)) found.push(text);
    } else if (ts.isJsxAttribute(node) && TEXT_ATTRIBUTES.has(node.name.getText())) {
      const init = node.initializer;
      if (init && ts.isStringLiteral(init) && hasWords(init.text) && !UNIVERSAL.has(init.text)) {
        found.push(`${node.name.getText()}="${init.text}"`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

describe("testi dell'interfaccia nel catalogo", () => {
  it.each(FILES)("%s non scrive testi a mano", (file) => {
    expect(hardcodedTexts(file)).toEqual([]);
  });
});

describe("semaforo: mai il colore da solo (design S4)", () => {
  // Il colore del rischio come fondo pieno vive solo in RiskDot, che ci mette sopra ✓ ! ✕.
  // Restano liberi: le tinte (`bg-risk-red/15`), i bordi, i testi `-ink` e il giallo del
  // fulmine sulla mappa, che ha già la sua icona.
  it.each(FILES.filter((f) => !f.endsWith("RiskDot.tsx")))("%s non usa verde o rosso pieni senza simbolo", (file) => {
    const code = readFileSync(join(ROOT, file), "utf8");
    expect(code.match(/var\(--color-risk-(green|red)\)|\bbg-risk-(green|amber|red)\b(?!\/)/g) ?? []).toEqual([]);
  });

  it("RiskDot ha un simbolo diverso per ogni colore", () => {
    expect(new Set(Object.values(RISK_SYMBOL)).size).toBe(3);
  });
});

describe("scala tipografica", () => {
  it.each(FILES)("%s usa solo le misure della scala", (file) => {
    const code = readFileSync(join(ROOT, file), "utf8");
    // text-[13px] scritto a mano, o la scala di Tailwind al posto della nostra
    expect(code.match(/\btext-\[\d+(\.\d+)?(px|rem)\]|\btext-(xs|sm|base|lg|[2-9]?xl)\b/g) ?? []).toEqual([]);
  });
});
