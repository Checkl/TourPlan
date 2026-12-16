"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { generateToken, hashToken } from "@/lib/auth/crypto";
import { requireAdmin } from "@/lib/auth/session";

const DAY = 24 * 60 * 60 * 1000;

/** Erzeugt einen Einladungslink. Das Klartext-Token wird nur einmal zurückgegeben. */
export async function createInviteAction(note: string): Promise<{ token: string }> {
  const admin = await requireAdmin();
  const token = generateToken();
  await db.accessLink.create({
    data: {
      tokenHash: hashToken(token),
      purpose: "INVITE",
      note: note.trim().slice(0, 200) || null,
      createdById: admin.id,
      expiresAt: new Date(Date.now() + 7 * DAY),
    },
  });
  revalidatePath("/admin");
  return { token };
}

export async function createResetLinkAction(userId: string): Promise<{ token: string }> {
  const admin = await requireAdmin();
  const token = generateToken();
  // ältere, unbenutzte Reset-Links für dieses Konto ungültig machen
  await db.accessLink.deleteMany({ where: { userId, purpose: "PASSWORD_RESET", usedAt: null } });
  await db.accessLink.create({
    data: {
      tokenHash: hashToken(token),
      purpose: "PASSWORD_RESET",
      userId,
      createdById: admin.id,
      expiresAt: new Date(Date.now() + DAY),
    },
  });
  return { token };
}

export async function revokeLinkAction(linkId: string) {
  await requireAdmin();
  await db.accessLink.deleteMany({ where: { id: linkId, usedAt: null } });
  revalidatePath("/admin");
}

export async function setAdminAction(userId: string, isAdmin: boolean) {
  const admin = await requireAdmin();
  if (userId === admin.id) return; // sich selbst nicht die Admin-Rechte entziehen
  await db.user.update({ where: { id: userId }, data: { isAdmin } });
  revalidatePath("/admin");
}
