"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { t } from "@/i18n/de";
import { checkPayment, startPayment } from "@/lib/payments/service";
import { allowRequest, clientIp } from "@/lib/rateLimit";

const O = t.onlinePayment;
const tokenSchema = z.string().min(20).max(100);
const providerSchema = z.enum(["SUMUP", "PAYPAL", "SIMULATION"]);

export async function startPaymentAction(token: string, _: { error: string } | undefined, formData: FormData): Promise<{ error: string }> {
  const tk = tokenSchema.safeParse(token);
  const provider = providerSchema.safeParse(formData.get("provider"));
  if (!tk.success || !provider.success) return { error: O.errors.unavailable };
  if (!allowRequest(`pay:${clientIp(await headers())}`, 20, 10 * 60_000)) return { error: O.errors.busy };
  const res = await startPayment(tk.data, provider.data);
  if ("error" in res) {
    revalidatePath("/t/[slug]/zahlung/[token]", "page");
    return { error: O.errors[res.error] };
  }
  redirect(res.url);
}

/** Stand beim Anbieter abfragen (die Seite ruft das nach der Rückkehr regelmäßig auf) */
export async function checkPaymentAction(token: string) {
  const tk = tokenSchema.safeParse(token);
  if (!tk.success) return "GONE" as const;
  if (!allowRequest(`paycheck:${tk.data}`, 40, 60_000)) return "OPEN" as const;
  return checkPayment(tk.data);
}
