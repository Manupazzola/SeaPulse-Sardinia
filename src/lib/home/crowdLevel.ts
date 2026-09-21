import type { CrowdLevel } from "@/lib/supabase/enums";

export const CROWD_LEVEL_LABEL: Record<CrowdLevel, string> = {
  poco: "Poco affollato",
  normale: "Normale",
  affollato: "Affollato",
};
