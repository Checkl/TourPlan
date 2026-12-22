/** Läuft einmal beim Serverstart: prüft jede Minute offene Online-Zahlungen und abgelaufene Reservierungen */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { sweepPayments } = await import("@/lib/payments/service");
  const g = globalThis as unknown as { paymentSweep?: NodeJS.Timeout };
  clearInterval(g.paymentSweep);
  let running = false;
  g.paymentSweep = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await sweepPayments();
    } catch (e) {
      console.error("Zahlungsprüfung fehlgeschlagen", e);
    } finally {
      running = false;
    }
  }, 60_000);
  g.paymentSweep.unref();
}
