import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseEmailOtpType } from "@/lib/supabase/emailOtpType";

const DIR = "supabase/templates";
const templates = readdirSync(DIR).filter((f) => f.endsWith(".html"));

// Variabili documentate da Supabase per questi modelli (guides/auth/auth-email-templates).
const ALLOWED_VARIABLES = ["SiteURL", "TokenHash", "Email", "NewEmail"];

describe.each(templates)("modello email %s", (file) => {
  const html = readFileSync(`${DIR}/${file}`, "utf8");

  it("porta a /auth/confirm con un tipo accettato, dal pulsante e dal link di riserva", () => {
    const links = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    expect(links).toHaveLength(2);
    expect(links[0]).toBe(links[1]);
    const match = links[0].match(/^\{\{ \.SiteURL \}\}\/auth\/confirm\?token_hash=\{\{ \.TokenHash \}\}&type=(\w+)$/);
    expect(parseEmailOtpType(match?.[1] ?? null)).not.toBeNull();
    expect(html).toContain(`>${links[0]}</a>`);
  });

  it("usa solo variabili di Supabase che esistono", () => {
    const names = [...html.matchAll(/\{\{\s*\.?(\w+)[^}]*\}\}/g)].map((m) => m[1]);
    expect(names.filter((n) => !ALLOWED_VARIABLES.includes(n))).toEqual([]);
  });

  it("dice cosa fare a chi non l'ha richiesta", () => {
    expect(html).toContain("Se non hai richiesto tu questa email, ignorala");
  });
});
