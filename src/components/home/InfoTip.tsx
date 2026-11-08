"use client";

import { useId, useState, type ReactNode } from "react";
import { GLOSSARY, type GlossaryKey } from "@/lib/home/glossary";
import { t } from "@/lib/i18n/t";

/**
 * Pulsante "i" + spiegazione che si apre SOTTO, dentro la scheda (non un
 * tooltip: su telefono non c'è hover e i fumetti escono dallo schermo).
 * Restituisce bottone e pannello separati, così ogni chiamante li mette dove serve.
 */
export function useInfoTip(term: GlossaryKey): { button: ReactNode; panel: ReactNode } {
  const [open, setOpen] = useState(false);
  const id = useId();
  const button = (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        setOpen((o) => !o);
      }}
      aria-expanded={open}
      aria-controls={id}
      aria-label={t(open ? "common.info.close" : "common.info.open")}
      // area di tocco più grande del cerchietto (p-1.5 + -m-1.5)
      className="-m-1.5 inline-flex shrink-0 p-1.5 align-middle"
    >
      <span
        className={`flex h-3.5 w-3.5 items-center justify-center rounded-full border text-micro font-semibold normal-case italic leading-none tracking-normal transition-colors ${
          open ? "border-accent bg-accent text-on-accent" : "border-ink-3/60 text-ink-3"
        }`}
      >
        i
      </span>
    </button>
  );
  const panel = open ? (
    <p
      id={id}
      className="mt-1.5 rounded-md bg-card-2 px-2 py-1.5 text-label font-normal normal-case leading-snug tracking-normal text-ink-2"
    >
      {GLOSSARY[term]}
    </p>
  ) : null;
  return { button, panel };
}

/** Per usarlo dove non si può chiamare un hook: `children` riceve il pulsante, il pannello va sotto. */
export function WithInfo({ term, children }: { term: GlossaryKey; children: (button: ReactNode) => ReactNode }) {
  const tip = useInfoTip(term);
  return (
    <>
      {children(tip.button)}
      {tip.panel}
    </>
  );
}
