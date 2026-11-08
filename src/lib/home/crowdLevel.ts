import type { CrowdLevel } from "@/lib/supabase/enums";
import { t } from "@/lib/i18n/t";

/** Livelli di affollamento in ordine, per le scelte rapide. */
export const CROWD_LEVELS: readonly CrowdLevel[] = ["poco", "normale", "affollato"];

/** Nome mostrato (dal catalogo dei testi). */
export function crowdLevelLabel(level: CrowdLevel): string {
  return t(`crowd.${level}`);
}
