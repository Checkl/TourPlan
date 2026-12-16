"use client";

import { Button } from "@/components/ui";
import { t } from "@/i18n/de";

export function PrintButtons() {
  return (
    <div className="flex gap-2">
      <Button variant="ghost" onClick={() => window.close()}>
        {t.print.back}
      </Button>
      <Button onClick={() => window.print()}>{t.print.print}</Button>
    </div>
  );
}
