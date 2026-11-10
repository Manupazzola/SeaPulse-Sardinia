import { existsSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import manifest from "./manifest";

const PUBLIC_DIR = path.resolve(__dirname, "../../public");
/** Blu notte del logo: fondo delle icone e dello schermo d'avvio. */
const BACKGROUND = [0x10, 0x26, 0x2f];
/** Zona sicura delle icone maskable: cerchio centrale di raggio 40% del lato. */
const SAFE_RADIUS = 0.4;

const icons = manifest().icons ?? [];
const maskable = icons.filter((icon) => icon.purpose === "maskable");

describe("manifest PWA", () => {
  it("ogni icona dichiarata esiste, con la misura dichiarata", async () => {
    expect(icons.length).toBeGreaterThan(0);
    for (const icon of icons) {
      const file = path.join(PUBLIC_DIR, icon.src);
      expect(existsSync(file), icon.src).toBe(true);
      const meta = await sharp(file).metadata();
      expect(`${meta.width}x${meta.height}`, icon.src).toBe(icon.sizes);
    }
  });

  it("ha icone normali e maskable a 192 e 512", () => {
    for (const purpose of ["any", "maskable"]) {
      const sizes = icons.filter((icon) => icon.purpose === purpose).map((icon) => icon.sizes);
      expect(sizes.sort(), purpose).toEqual(["192x192", "512x512"]);
    }
  });

  it("icone maskable: fondo pieno e logo tutto dentro la zona sicura", async () => {
    for (const icon of maskable) {
      const { data, info } = await sharp(path.join(PUBLIC_DIR, icon.src))
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const center = (info.width - 1) / 2;
      let outsideNotBackground = 0;
      let transparent = 0;
      let insideLogo = 0;
      for (let y = 0; y < info.height; y++) {
        for (let x = 0; x < info.width; x++) {
          const i = (y * info.width + x) * 4;
          if (data[i + 3] !== 255) transparent++;
          const isBackground = BACKGROUND.every((value, c) => Math.abs(data[i + c] - value) <= 2);
          const inside = Math.hypot(x - center, y - center) <= SAFE_RADIUS * info.width;
          if (!inside && !isBackground) outsideNotBackground++;
          if (inside && !isBackground) insideLogo++;
        }
      }
      expect(transparent, `${icon.src}: pixel trasparenti`).toBe(0);
      expect(outsideNotBackground, `${icon.src}: logo fuori dalla zona sicura`).toBe(0);
      expect(insideLogo, `${icon.src}: logo assente`).toBeGreaterThan(0);
    }
  });
});
