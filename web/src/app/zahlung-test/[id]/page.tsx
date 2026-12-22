import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Alert, Button, Card } from "@/components/ui";
import { t } from "@/i18n/de";
import { formatEuro } from "@/lib/payment";
import { finishSimulated, simulatedPayment } from "@/lib/payments/simulation";

export const instant = false;

const S = t.onlinePayment.simulation;

/** Bezahlseite des simulierten Anbieters – nur in der Entwicklung mit PAYMENT_SIMULATION=1 */
export default async function SimulatedCheckoutPage({ params }: PageProps<"/zahlung-test/[id]">) {
  await connection();
  const { id } = await params;
  const entry = simulatedPayment(id);
  if (!entry) notFound();

  async function finish(formData: FormData) {
    "use server";
    const url = finishSimulated(id, formData.get("ok") === "1");
    if (!url) notFound();
    const back = new URL(url);
    redirect(back.pathname + back.search);
  }

  return (
    <main className="mx-auto w-full max-w-md px-4 py-10">
      <Card className="flex flex-col gap-4">
        <h1 className="text-2xl font-extrabold">{S.title}</h1>
        <p>{entry.description}</p>
        <p className="text-xl font-extrabold">{formatEuro(entry.amountCents)}</p>
        {entry.state === "EXPIRED" ? (
          <Alert kind="warning">{S.expired}</Alert>
        ) : (
          <form action={finish} className="flex flex-wrap gap-2">
            <Button name="ok" value="1">
              {S.succeed}
            </Button>
            <Button name="ok" value="0" variant="secondary">
              {S.fail}
            </Button>
          </form>
        )}
      </Card>
    </main>
  );
}
