import { z } from "zod";
import { handleProviderEvent } from "@/lib/payments/service";

const id = z.string().min(1).max(200);
const eventSchema = z.object({
  event_type: z.string(),
  resource: z.object({ id: id.optional(), supplementary_data: z.object({ related_ids: z.object({ order_id: id.optional() }).optional() }).optional() }),
});

/**
 * Statusmeldung von PayPal (freiwillig, ohne sie übernimmt die minütliche Prüfung).
 * Aus der Meldung wird nur die Auftragsnummer gelesen und der Stand dann bei PayPal abgefragt –
 * eine gefälschte Meldung kann deshalb nichts als bezahlt markieren.
 */
export async function POST(req: Request) {
  const parsed = eventSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  const { event_type, resource } = parsed.data;
  const orderId = event_type.startsWith("CHECKOUT.ORDER.") ? resource.id : resource.supplementary_data?.related_ids?.order_id;
  if (!orderId) return new Response(null, { status: 204 });
  try {
    await handleProviderEvent("PAYPAL", orderId);
  } catch (e) {
    console.error("PayPal-Meldung konnte nicht verarbeitet werden", e);
    return new Response(null, { status: 500 }); // PayPal versucht es später erneut
  }
  return new Response(null, { status: 204 });
}
