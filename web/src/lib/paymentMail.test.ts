import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { paymentMailParts } = await import("./paymentMail");
const { mailLayout } = await import("./mail");

const cfg = { accountResolved: true as const, paymentMode: "ONLINE" as const, entryFeeCents: 2000, paymentHolder: "Verein", paymentIban: "DE89370400440532013000", paymentBic: null, paymentNote: "Hinweis" };
const url = "https://example.test/t/cup/zahlung/geheim";

describe("paymentMailParts bei Online-Zahlung", () => {
  it("enthält Link und Frist, aber keine Bankverbindung", async () => {
    const parts = await paymentMailParts(cfg, "cup", "Bienen", { url, until: new Date("2027-01-15T12:00:00Z") });
    const text = parts!.text.join("\n");
    expect(text).toContain(url);
    expect(text).toContain("15.01.2027");
    expect(text).not.toContain("DE89");
    const html = mailLayout({ title: "Cup", paragraphs: [], box: parts!.box });
    expect(html).toContain(`href="${url}"`);
    expect(html).not.toContain("cid:");
  });
  it("lässt die Zahlungsinfos ohne Link weg", async () => {
    expect(await paymentMailParts(cfg, "cup", "Bienen")).toBeNull();
  });
  it("schickt bei Überweisung weiter Bankverbindung und QR-Code", async () => {
    const parts = await paymentMailParts({ ...cfg, paymentMode: "TRANSFER" }, "cup", "Bienen");
    expect(parts!.text.join("\n")).toContain("DE89 3704");
    expect(parts!.attachments).toHaveLength(1);
  });
});
