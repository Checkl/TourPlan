import { PrismaClient } from "@/generated/prisma/client";

// Eine Instanz pro Prozess (verhindert zu viele Verbindungen beim Hot-Reload)
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
