import { z } from "zod";
import { handleProviderEvent } from "@/lib/payments/service";

const eventSchema = z.object({ id: z.string().min(1).max(200) });

/** Statusmeldung von SumUp. Sie ist nicht signiert – TourPlan fragt den Status deshalb immer selbst ab. */
export async function POST(req: Request) {
  const parsed = eventSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  try {
    await handleProviderEvent("SUMUP", parsed.data.id);
  } catch (e) {
    console.error("SumUp-Meldung konnte nicht verarbeitet werden", e);
    return new Response(null, { status: 500 }); // SumUp versucht es später erneut
  }
  return new Response(null, { status: 204 });
}
