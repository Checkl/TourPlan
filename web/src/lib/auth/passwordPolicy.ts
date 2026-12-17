import { t } from "@/i18n/de";

// Häufige und naheliegende Passwörter (Kleinschreibung) – werden abgelehnt, auch wenn sie lang genug sind
const COMMON = new Set([
  "12345678", "123456789", "1234567890", "123123123", "87654321", "11111111", "00000000", "12341234", "11223344",
  "password", "password1", "password123", "passwort", "passwort1", "passwort123", "passwort!", "kennwort", "kennwort1",
  "qwertz123", "qwertzui", "qwertzuiop", "qwerty123", "qwertyuiop", "asdfghjk", "asdfasdf", "yxcvbnm1",
  "hallo123", "hallohallo", "hallo1234", "iloveyou", "letmein1", "welcome1", "willkommen", "willkommen1", "geheim123",
  "sommer2024", "sommer2025", "sommer2026", "sommer2027", "winter2025", "winter2026", "fussball", "fussball1",
  "volleyball", "volleyball1", "volleyball123", "beachvolleyball", "beachvolley", "beach2026", "beach2027",
  "turnier123", "turnier2026", "turnier2027", "tourplan", "tourplan1", "tourplan123", "admin123", "administrator",
  "dragon12", "monkey12", "master12", "sunshine", "football", "baseball", "superman", "batman123", "schatz123",
]);

/** Grund, warum ein Passwort nicht taugt, oder null. Länge prüft das Schema separat. */
export function passwordProblem(password: string, context: { email?: string | null; name?: string | null } = {}): string | null {
  const pw = password.toLowerCase();
  if (COMMON.has(pw) || /^(.)\1+$/.test(pw)) return t.auth.passwordCommon;
  const local = context.email?.split("@")[0]?.toLowerCase();
  if ((local && local.length >= 3 && pw.includes(local)) || (context.email && pw === context.email.toLowerCase())) return t.auth.passwordPersonal;
  const name = context.name?.toLowerCase().replace(/\s+/g, "");
  if (name && name.length >= 4 && pw.replace(/\s+/g, "") === name) return t.auth.passwordPersonal;
  return null;
}
