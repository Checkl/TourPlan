import { describe, expect, it, vi } from "vitest";
import { sumupAdapter } from "./sumup";

const base = { id: "co_1", status: "PENDING", amount: 20.5, currency: "EUR", hosted_checkout_url: "https://checkout.sumup.com/pay/x" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function setup(...responses: Response[]) {
  const f = vi.fn<typeof fetch>();
  for (const r of responses) f.mockResolvedValueOnce(r);
  return { f, sumup: sumupAdapter({ apiKey: "test", merchantCode: "MTEST" }, f) };
}
const input = {
  reference: "pay1",
  amountCents: 2050,
  description: "Startgeld",
  returnUrl: "https://example.test/zurueck",
  cancelUrl: "https://example.test/",
  webhookUrl: null,
  validUntil: new Date("2027-01-01T10:00:00Z"),
};

describe("sumupAdapter", () => {
  it("legt einen Checkout in Euro an, ohne Webhook-Adresse bei lokalem Betrieb", async () => {
    const { f, sumup } = setup(json(base, 201));
    expect(await sumup.create(input)).toEqual({ providerId: "co_1", checkoutUrl: base.hosted_checkout_url });
    const body = JSON.parse(String(f.mock.calls[0][1]?.body));
    expect(body).toMatchObject({ checkout_reference: "pay1", amount: 20.5, currency: "EUR", merchant_code: "MTEST", hosted_checkout: { enabled: true } });
    expect(body).not.toHaveProperty("return_url");
  });

  it("liest Status, Betrag und Transaktion", async () => {
    const { sumup } = setup(
      json({ ...base, status: "PAID", transactions: [{ transaction_code: "A", status: "FAILED" }, { transaction_code: "B", status: "SUCCESSFUL" }] }),
    );
    expect(await sumup.fetch("co_1")).toEqual({ state: "PAID", amountCents: 2050, currency: "EUR", transactionCode: "B" });
  });

  it("schließt einen offenen Checkout", async () => {
    const { sumup } = setup(json({ ...base, status: "EXPIRED" }));
    expect(await sumup.cancel("co_1")).toEqual({ state: "EXPIRED" });
  });

  it("erkennt beim Schließen, dass schon bezahlt wurde", async () => {
    const { sumup } = setup(json({ error_code: "CHECKOUT_PROCESSED" }, 409), json({ ...base, status: "PAID" }));
    expect(await sumup.cancel("co_1")).toMatchObject({ state: "PAID", amountCents: 2050 });
  });

  it("meldet Fehler, statt eine Zahlung anzunehmen", async () => {
    await expect(setup(json({}, 401)).sumup.fetch("co_1")).rejects.toThrow("HTTP 401");
    await expect(setup(json({ ...base, status: "NEU" })).sumup.fetch("co_1")).rejects.toThrow();
  });
});
