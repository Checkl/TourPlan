import "server-only";
import { db } from "@/lib/db";
import { resolveAccount, type AccountSource, type PaymentAccount } from "@/lib/payment";

/** Appweiter Standardtext für die Hinweise im Anmeldeformular */
export async function defaultRegistrationNotes(): Promise<string | null> {
  const s = await db.appSettings.findUnique({ where: { id: 1 }, select: { registrationNotes: true } });
  return s?.registrationNotes ?? null;
}

/** Zentrale Bankverbindung für das Startgeld (Verwaltung); null, solange keine hinterlegt ist */
export async function defaultPaymentAccount(client: Pick<typeof db, "appSettings"> = db): Promise<PaymentAccount | null> {
  const s = await client.appSettings.findUnique({ where: { id: 1 }, select: { paymentHolder: true, paymentIban: true, paymentBic: true } });
  return s?.paymentHolder && s.paymentIban ? s : null;
}

/** Turnierdaten mit der gültigen Bankverbindung: eigene des Turniers oder die zentrale */
export async function withPaymentAccount<T extends AccountSource>(tr: T, client?: Pick<typeof db, "appSettings">) {
  return resolveAccount(tr, tr.paymentOwnAccount ? null : await defaultPaymentAccount(client));
}
