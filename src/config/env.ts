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
  /** Verifica la richiesta cron in arrivo, non serve al cron per chiamare fuori. */
  cronSecret: () => requireEnv("CRON_SECRET", process.env.CRON_SECRET),
};
