import { appManifest, manifestResponse } from "@/lib/pwa";
import { t } from "@/i18n/de";

export function GET() {
  return manifestResponse(appManifest({ name: t.app.name, start: "/" }));
}
