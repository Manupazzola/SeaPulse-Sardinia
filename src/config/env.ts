function requireEnv(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export const env = {
  // Riferimenti letterali (process.env.NEXT_PUBLIC_X) e non dinamici
  // (process.env[nome]): Next.js inlinea le NEXT_PUBLIC_* nel bundle browser
  // solo sostituendo lookup statici a compile time. Un lookup dinamico
  // resterebbe `undefined` lato client (il `process.env` del browser non è
  // il vero ambiente Node), anche se funziona lato server per coincidenza.
  supabaseUrl: () => requireEnv("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL),
  supabaseAnonKey: () =>
    requireEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
  supabaseServiceRoleKey: () =>
    requireEnv("SUPABASE_SERVICE_ROLE_KEY", process.env.SUPABASE_SERVICE_ROLE_KEY),
  // Opzionale: senza, Umami resta spento (v. src/app/layout.tsx).
  umamiWebsiteId: () => process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID,
};
