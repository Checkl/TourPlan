import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";

// Geheimnisse (z. B. SMTP-Passwort) verschlüsselt in der Datenbank ablegen, damit sie nicht im Klartext
// in Datenbank-Backups stehen. Der Schlüssel leitet sich aus dem Datenbank-Passwort ab: keine zusätzliche
// Einrichtung nötig, aber nach dessen Änderung muss das Geheimnis neu eingegeben werden.

const keys = new Map<string, Buffer>();
function key(): Buffer {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL fehlt");
  let k = keys.get(url);
  if (!k) {
    // nur das Passwort, damit ein anderer Hostname (Umzug) nichts ändert
    k = scryptSync(new URL(url).password || url, "tourplan-settings-v1", 32);
    keys.set(url, k);
  }
  return k;
}

/** Format: v1.<iv>.<tag>.<daten>, jeweils base64url */
export function seal(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", ...[iv, c.getAuthTag(), data].map((b) => b.toString("base64url"))].join(".");
}

/** null, wenn der Wert beschädigt ist oder mit einem anderen Schlüssel verschlüsselt wurde */
export function unseal(sealed: string): string | null {
  const [v, iv, tag, data] = sealed.split(".");
  if (v !== "v1" || !iv || !tag || data === undefined) return null;
  try {
    const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"), { authTagLength: 16 });
    d.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([d.update(Buffer.from(data, "base64url")), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}
