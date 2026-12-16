import { db } from "@/lib/db";
import { generateToken } from "@/lib/auth/crypto";
import { slugify } from "@/lib/format";

/** Freie öffentliche Adresse aus dem Namen (bei Kollision mit kurzem Zufallssuffix) */
export async function uniqueSlug(name: string, preferred?: string) {
  const base = preferred || slugify(name) || "turnier";
  if (!(await db.tournament.findUnique({ where: { slug: base } }))) return base;
  for (;;) {
    const candidate = `${base}-${generateToken(3).toLowerCase().replace(/[^a-z0-9]/g, "")}`;
    if (!(await db.tournament.findUnique({ where: { slug: candidate } }))) return candidate;
  }
}
