import { describe, expect, it, vi } from "vitest";
import { paypalAdapter } from "./paypal";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const amount = { currency_code: "EUR", value: "20.50" };
const order = (status: string, captures?: { id: string; status: string }[]) => ({
  id: "ORDER1",
  status,
  purchase_units: [{ amount, ...(captures ? { payments: { captures: captures.map((c) => ({ ...c, amount })) } } : {}) }],
});

let n = 0;
/** eigene Client-ID je Test, damit das Token nicht aus einem anderen Test stammt */
function setup(...responses: Response[]) {
  const f = vi.fn<typeof fetch>();
  f.mockResolvedValueOnce(json({ access_token: "tok", expires_in: 3600 }));
  for (const r of responses) f.mockResolvedValueOnce(r);
  return { f, paypal: paypalAdapter({ clientId: `c${n++}`, clientSecret: "s", env: "sandbox" }, f) };
}
const input = {
  reference: "pay1",
  amountCents: 2050,
  description: "x".repeat(200),
  returnUrl: "https://example.test/p?zurueck=1",
  cancelUrl: "https://example.test/p",
  webhookUrl: null,
  validUntil: new Date(),
};

describe("paypalAdapter", () => {
  it("legt einen Auftrag an und leitet zur Freigabe", async () => {
    const { f, paypal } = setup(json({ id: "ORDER1", links: [{ rel: "self", href: "https://a" }, { rel: "payer-action", href: "https://www.sandbox.paypal.com/x" }] }));
    expect(await paypal.create(input)).toEqual({ providerId: "ORDER1", checkoutUrl: "https://www.sandbox.paypal.com/x" });
    expect(String(f.mock.calls[1][0])).toBe("https://api-m.sandbox.paypal.com/v2/checkout/orders");
    const init = f.mock.calls[1][1]!;
    expect(new Headers(init.headers).get("PayPal-Request-Id")).toBe("create-pay1");
    const body = JSON.parse(String(init.body));
    expect(body.purchase_units[0].amount).toEqual(amount);
    expect(body.purchase_units[0].description).toHaveLength(127);
  });

  it("gilt erst mit dem Einzug als bezahlt", async () => {
    expect((await setup(json(order("PAYER_ACTION_REQUIRED"))).paypal.fetch("ORDER1")).state).toBe("OPEN");
    expect((await setup(json(order("APPROVED"))).paypal.fetch("ORDER1")).state).toBe("APPROVED");
    expect((await setup(json(order("COMPLETED", [{ id: "C", status: "PENDING" }]))).paypal.fetch("ORDER1")).state).toBe("PROCESSING");
    expect((await setup(json(order("COMPLETED", [{ id: "C", status: "DECLINED" }]))).paypal.fetch("ORDER1")).state).toBe("EXPIRED");
    expect(await setup(json(order("COMPLETED", [{ id: "C", status: "COMPLETED" }]))).paypal.fetch("ORDER1")).toEqual({
      state: "PAID",
      amountCents: 2050,
      currency: "EUR",
      transactionCode: "C",
    });
    await expect(setup(json(order("COMPLETED"))).paypal.fetch("ORDER1")).rejects.toThrow();
  });

  it("zieht ein und verlässt sich auf den Auftrag, auch wenn schon eingezogen wurde", async () => {
    const paid = order("COMPLETED", [{ id: "C", status: "COMPLETED" }]);
    const a = setup(json({}, 201), json(paid));
    expect((await a.paypal.capture!("ORDER1", "pay1")).state).toBe("PAID");
    expect(new Headers(a.f.mock.calls[1][1]!.headers).get("PayPal-Request-Id")).toBe("capture-pay1");
    const b = setup(json({ details: [{ issue: "ORDER_ALREADY_CAPTURED" }] }, 422), json(paid));
    expect((await b.paypal.capture!("ORDER1", "pay1")).state).toBe("PAID");
  });

  it("unterscheidet abgelehnte Zahlung und Störung", async () => {
    const declined = setup(json({ details: [{ issue: "INSTRUMENT_DECLINED" }] }, 422), json(order("APPROVED")));
    expect((await declined.paypal.capture!("ORDER1", "pay1")).state).toBe("FAILED");
    await expect(setup(json({}, 500), json(order("APPROVED"))).paypal.capture!("ORDER1", "pay1")).rejects.toThrow("HTTP 500");
  });

  it("schließt nur, was nicht eingezogen wurde", async () => {
    expect((await setup(json(order("APPROVED"))).paypal.cancel("ORDER1")).state).toBe("EXPIRED");
    expect((await setup(json({}, 404)).paypal.cancel("ORDER1")).state).toBe("EXPIRED");
    expect((await setup(json(order("COMPLETED", [{ id: "C", status: "COMPLETED" }]))).paypal.cancel("ORDER1")).state).toBe("PAID");
    expect((await setup(json(order("COMPLETED", [{ id: "C", status: "PENDING" }]))).paypal.cancel("ORDER1")).state).toBe("PROCESSING");
  });

  it("meldet sich bei abgelaufenem Token einmal neu an", async () => {
    const { f, paypal } = setup(json({}, 401), json({ access_token: "neu", expires_in: 3600 }), json(order("CREATED")));
    expect((await paypal.fetch("ORDER1")).state).toBe("OPEN");
    expect(f).toHaveBeenCalledTimes(4);
  });
});
