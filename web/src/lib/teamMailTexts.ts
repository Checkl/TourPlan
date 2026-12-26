import { z } from "zod";
import { t } from "@/i18n/de";

// Anpassbare Mailtexte an Teams (rein, ohne Server-Abhängigkeiten – wird auch im Browser für die Vorschau genutzt)

export const MAIL_KINDS = ["receivedConfirmed", "receivedPending", "receivedWaitlist", "confirmed", "waitlist", "paymentDue", "paymentReceived"] as const;
export type MailKind = (typeof MAIL_KINDS)[number];
export type MailText = { subject: string; body: string };
export type MailTexts = Partial<Record<MailKind, Partial<MailText>>>;

export const DEFAULT_MAIL_TEXTS: Record<MailKind, MailText> = t.teamMail.defaults;

export const SUBJECT_MAX = 200;
export const BODY_MAX = 4000;

const textSchema = z.object({ subject: z.string().max(SUBJECT_MAX).optional(), body: z.string().max(BODY_MAX).optional() });
export const mailTextsSchema = z.object(Object.fromEntries(MAIL_KINDS.map((k) => [k, textSchema.optional()])) as Record<MailKind, z.ZodOptional<typeof textSchema>>);

/** Gespeicherte Texte lesen; Ungültiges wird ignoriert */
export function parseMailTexts(json: unknown): MailTexts {
  const parsed = mailTextsSchema.safeParse(json ?? {});
  return parsed.success ? parsed.data : {};
}

/** Nur speichern, was vom Standard abweicht – so wirken spätere Änderungen am Standardtext weiter */
export function compactMailTexts(texts: MailTexts): MailTexts {
  const out: MailTexts = {};
  for (const k of MAIL_KINDS) {
    const def = DEFAULT_MAIL_TEXTS[k];
    const subject = texts[k]?.subject?.trim();
    const body = texts[k]?.body?.replace(/\r\n/g, "\n").trim();
    const entry: Partial<MailText> = {};
    if (subject && subject !== def.subject) entry.subject = subject;
    if (body && body !== def.body) entry.body = body;
    if (entry.subject || entry.body) out[k] = entry;
  }
  return out;
}

/** Betreff und Text einer Mailart: eigener Text, sonst Standard */
export function resolveMailText(texts: MailTexts, kind: MailKind): MailText {
  const def = DEFAULT_MAIL_TEXTS[kind];
  return { subject: texts[kind]?.subject?.trim() || def.subject, body: texts[kind]?.body?.trim() || def.body };
}

export type MailVars = { name: string; team: string; turnier: string; platz: string; datum: string; ort: string; verwendungszweck?: string; pin?: string; mitspieler?: string };

/** {name}, {team} … ersetzen (Groß-/Kleinschreibung egal); unbekannte Platzhalter bleiben stehen */
export function fillPlaceholders(text: string, vars: MailVars): string {
  return text.replace(/\{(\w+)\}/g, (all, key: string) => {
    const v = vars[key.toLowerCase() as keyof MailVars];
    return v === undefined ? all : v;
  });
}

/** Enthält ein Text den Platzhalter {pin}? */
export const usesPin = (...texts: string[]) => texts.some((x) => /\{pin\}/i.test(x));

/** Text in Absätze teilen (Leerzeile = neuer Absatz) */
export function toParagraphs(body: string): string[] {
  return body
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}
