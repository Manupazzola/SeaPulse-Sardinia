// Stub per i test: il pacchetto reale "server-only" lancia un errore se
// importato fuori dal bundler Next.js (nessun React Server Component qui,
// solo Vitest), quindi in test lo sostituiamo con un no-op via alias.
export {};
