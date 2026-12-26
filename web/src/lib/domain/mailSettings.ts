import { z } from "zod";
import { t } from "@/i18n/de";

const E = t.admin.mail.errors;
const line = (max: number) => z.string().trim().max(max).regex(/^[^\r\n]*$/);

/** Eingaben für den Mailversand (Verwaltung); ein leeres Passwort heißt „gespeichertes behalten“ */
export const mailSettingsSchema = z.object({
  host: line(200).regex(/^[a-z0-9]([a-z0-9.:-]*[a-z0-9])?$/i, E.host),
  port: z.string().trim().regex(/^\d{1,5}$/, E.port).transform(Number).refine((p) => p >= 1 && p <= 65535, E.port),
  user: line(200),
  password: z.string().max(500),
  fromName: line(100),
  fromAddress: z.string().trim().pipe(z.email(E.from).max(200)),
});

export type MailSettingsInput = z.input<typeof mailSettingsSchema>;

type Target = { host: string | null; port: number | null; user: string | null };

/**
 * Darf das gespeicherte Passwort weiter gelten? Nur für denselben Server und Benutzer –
 * sonst ließe es sich durch einen anderen Servernamen an Dritte schicken.
 */
export function keepsPassword(saved: Target, next: { host: string; port: number; user: string }): boolean {
  return saved.host?.toLowerCase() === next.host.toLowerCase() && saved.port === next.port && saved.user === next.user;
}
