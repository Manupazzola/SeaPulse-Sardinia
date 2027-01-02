import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { LockIcon } from "@/components/ui/SoftLock";
import { t } from "@/lib/i18n/t";
import { SheetHeader, SheetShell } from "./SheetUi";

/**
 * Pannello che l'ospite vede al posto di una vista per registrati (cam, dettaglio
 * orario): cosa c'è dentro, "Accedi gratis" e "Non ora". Mai il contenuto vero, e mai
 * subito il login: prima si spiega perché lo si chiede.
 */
export function LockedView({
  spotName,
  subtitle,
  body,
  onLoginRequest,
  onBack,
  variant,
}: {
  spotName: string;
  subtitle: string;
  body: string;
  onLoginRequest: () => void;
  onBack: () => void;
  variant?: "sheet" | "panel";
}) {
  return (
    <SheetShell variant={variant}>
      <SheetHeader title={spotName} subtitle={subtitle} onBack={onBack} />
      <div className="px-4 pb-4">
        <Card className="flex flex-col gap-3">
          <p className="flex items-start gap-2.5 text-body text-ink-2">
            <span aria-hidden className="mt-0.5 shrink-0 text-accent">
              <LockIcon size={18} />
            </span>
            {body}
          </p>
          <div className="flex flex-col gap-1">
            <Button block onClick={onLoginRequest}>
              {t("lock.cta")}
            </Button>
            <Button block variant="quiet" onClick={onBack}>
              {t("lock.notNow")}
            </Button>
          </div>
        </Card>
      </div>
    </SheetShell>
  );
}
