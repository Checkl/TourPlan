import "server-only";
import { db } from "@/lib/db";

/** Appweiter Standardtext für die Hinweise im Anmeldeformular */
export async function defaultRegistrationNotes(): Promise<string | null> {
  const s = await db.appSettings.findUnique({ where: { id: 1 }, select: { registrationNotes: true } });
  return s?.registrationNotes ?? null;
}
