import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

// `next/font` funziona solo dentro la build di Next: qui basta un nome di classe.
vi.mock("next/font/google", () => ({ Archivo: () => ({ className: "archivo" }) }));

import { LOGO_DOT, LOGO_WAVE_PATH } from "./Logo";

const ROOT = path.resolve(__dirname, "../../..");
const SVG_DIR = path.join(ROOT, "COSE DA UMANO", "SeaPulse logo", "SVG");
const read = (name: string) => readFileSync(path.join(SVG_DIR, name), "utf8");
const css = readFileSync(path.join(ROOT, "src/app/globals.css"), "utf8");

/** Valore di `--sp-logo-ink` nel primo blocco che segue `selector`. */
function logoInk(selector: string): string | undefined {
  const block = css.slice(css.indexOf(selector));
  return block.slice(0, block.indexOf("}")).match(/--sp-logo-ink:\s*(#[0-9a-fA-F]{6})/)?.[1].toLowerCase();
}
const fillOf = (svg: string, tag: string) =>
  svg.match(new RegExp(`<${tag}\\b[^>]*fill="(#[0-9a-fA-F]{6})"`))?.[1].toLowerCase();

describe("logo dentro l'app", () => {
  it("onda e punto sono quelli dei file dell'autore", () => {
    for (const name of ["segno-blu.svg", "segno-schiuma.svg", "icona-app-1024.svg"]) {
      const svg = read(name);
      expect(svg, name).toContain(`d="${LOGO_WAVE_PATH}"`);
      expect(svg, name).toContain(`cx="${LOGO_DOT.cx}" cy="${LOGO_DOT.cy}" r="${LOGO_DOT.r}" fill="${LOGO_DOT.fill}"`);
    }
  });

  it("l'onda è blu notte sul chiaro e schiuma sullo scuro, come nei file dell'autore", () => {
    const blu = fillOf(read("segno-blu.svg"), "path");
    const schiuma = fillOf(read("segno-schiuma.svg"), "path");
    expect(blu).toBeDefined();
    expect(schiuma).toBeDefined();
    expect(logoInk(":root {")).toBe(blu);
    expect(logoInk(':root[data-theme="dark"]')).toBe(schiuma);
    expect(logoInk(':root:not([data-theme="light"])')).toBe(schiuma);
  });
});
