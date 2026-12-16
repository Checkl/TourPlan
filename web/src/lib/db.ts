import { PrismaClient } from "@/generated/prisma/client";

// Eine Instanz pro Prozess (verhindert zu viele Verbindungen beim Hot-Reload)
// Bilddaten (Logo, Urkunden-Hintergrund, Herobild) nie automatisch mitladen; wer sie braucht, wählt sie per select aus
function createClient() {
  return new PrismaClient({ omit: { tournament: { printLogo: true, certBackground: true, heroImage: true } } });
}

const globalForPrisma = globalThis as unknown as { prisma?: ReturnType<typeof createClient> };

export const db = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;

/** Client innerhalb einer Transaktion (mit denselben omit-Voreinstellungen wie db) */
export type Tx = Omit<typeof db, "$connect" | "$disconnect" | "$on" | "$transaction" | "$extends">;
