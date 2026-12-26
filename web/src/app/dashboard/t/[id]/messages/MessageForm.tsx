"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Card, Checkbox, Field, Input, cx, inputClass } from "@/components/ui";
import { fillPlaceholders, toParagraphs } from "@/lib/teamMailTexts";
import { t } from "@/i18n/de";
import { sendMessageAction, sendTestMessageAction } from "./actions";

const T = t.messages;
type Status = "CONFIRMED" | "PENDING" | "WAITLIST";
const STATUSES: Status[] = ["CONFIRMED", "PENDING", "WAITLIST"];

export function MessageForm({
  players,
  template,
  tournamentId,
  tournamentName,
  datum,
  ort,
  counts,
  mailConfigured,
  payment,
  online,
  pinLength,
}: {
  /** Einzelanmeldung: Nachricht geht an die Spieler:innen statt an die Teams */
  players: boolean;
  /** vorausgefüllter Text */
  template: { subject: string; body: string } | null;
  tournamentId: string;
  tournamentName: string;
  datum: string;
  ort: string;
  counts: Record<Status, { mail: number; none: number; unpaidMail: number }>;
  mailConfigured: boolean;
  payment: boolean;
  online: boolean;
  /** null = keine Bestätigungs-PINs in diesem Turnier */
  pinLength: number | null;
}) {
  const router = useRouter();
  const [audience, setAudience] = useState<Status[]>(["CONFIRMED"]);
  const [subject, setSubject] = useState(template?.subject ?? "");
  const [body, setBody] = useState(template?.body ?? "Hallo {name},\n\n");
  const [withLink, setWithLink] = useState(true);
  const [onlyUnpaid, setOnlyUnpaid] = useState(false);
  const [withPayment, setWithPayment] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [msg, setMsg] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [pending, start] = useTransition();

  const unpaidOnly = payment && onlyUnpaid;
  const recipients = audience.reduce((n, s) => n + (unpaidOnly ? counts[s].unpaidMail : counts[s].mail), 0);
  const withoutMail = audience.reduce((n, s) => n + counts[s].none, 0);
  const input = { subject, body, audience, withLink, onlyUnpaid: unpaidOnly, withPayment: payment && withPayment };
  const vars = { ...t.teamMail.example, platz: "", turnier: tournamentName, datum, ort, verwendungszweck: "TURNIER " + (players ? t.teamMail.example.name : t.teamMail.example.team), ...(players ? { mitspieler: T.exampleMates } : {}), ...(pinLength ? { pin: T.examplePin(pinLength) } : {}) };
  const filled = subject.trim() && body.trim();

  const toggle = (s: Status) => setAudience((a) => (a.includes(s) ? a.filter((x) => x !== s) : [...a, s]));

  function test() {
    setMsg(null);
    start(async () => {
      const res = await sendTestMessageAction(tournamentId, input);
      setMsg(res.error ? { kind: "error", text: res.error } : { kind: "success", text: res.ok! });
    });
  }
  function send() {
    setMsg(null);
    start(async () => {
      const res = await sendMessageAction(tournamentId, input);
      setConfirming(false);
      if (res.error) setMsg({ kind: "error", text: res.error });
      else {
        setMsg({ kind: "success", text: res.ok! });
        setSubject("");
        setBody("Hallo {name},\n\n");
        router.refresh();
      }
    });
  }

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold">{players ? T.playerTitle : T.title}</h2>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{players ? T.playerIntro : T.intro}</p>
      </div>
      {!mailConfigured && <Alert kind="info">{T.mailOff}</Alert>}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{T.audience}</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {STATUSES.map((s) => (
            <Checkbox
              key={s}
              label={T.audienceOption((players ? T.playerStatusLabel : T.statusLabel)[s], counts[s].mail + counts[s].none)}
              checked={audience.includes(s)}
              onChange={() => toggle(s)}
            />
          ))}
        </div>
        {payment && <Checkbox label={players ? T.playerOnlyUnpaid : t.payment.onlyUnpaid} checked={onlyUnpaid} onChange={(e) => setOnlyUnpaid(e.target.checked)} />}
        <p className="text-xs text-zinc-500">
          {T.recipients(recipients)}
          {withoutMail > 0 && ` · ${(players ? T.playerNoEmail : T.noEmail)(withoutMail)}`}
        </p>
      </fieldset>

      <Field label={T.subject}>
        <Input value={subject} maxLength={200} onChange={(e) => setSubject(e.target.value)} />
      </Field>
      <Field label={T.body} hint={T.bodyHint}>
        <textarea className={cx(inputClass, "min-h-48")} rows={9} maxLength={10000} value={body} onChange={(e) => setBody(e.target.value)} />
      </Field>
      <p className="text-xs text-zinc-500">
        <span className="font-medium">{T.placeholders}</span>{" "}
        {[...(players ? T.playerPlaceholderList : T.placeholderList), ...(pinLength ? [T.pinPlaceholder] : [])].map(([code, label], i) => (
          <span key={code}>
            {i > 0 && " · "}
            <code className="rounded bg-zinc-100 px-1 dark:bg-zinc-800">{code}</code> {label}
          </span>
        ))}
      </p>
      <Checkbox label={T.withLink} checked={withLink} onChange={(e) => setWithLink(e.target.checked)} />
      {payment && <Checkbox label={online ? t.payment.withPaymentOnline : t.payment.withPayment} checked={withPayment} onChange={(e) => setWithPayment(e.target.checked)} />}

      {filled && (
        <div className="rounded-md border border-dashed border-zinc-300 p-3 text-sm dark:border-zinc-700">
          <p className="mb-2 text-xs text-zinc-500">{T.preview}</p>
          <p className="mb-3 font-semibold">{fillPlaceholders(subject, vars)}</p>
          {toParagraphs(fillPlaceholders(body, vars)).map((p, i) => (
            <p key={i} className="mb-2 whitespace-pre-line">
              {p}
            </p>
          ))}
          {payment && withPayment && <p className="mt-3 text-xs text-zinc-500">+ {t.payment.settingsTitle}</p>}
          {withLink && <p className="mt-3 text-xs text-zinc-500">{t.teamMail.button}</p>}
        </div>
      )}

      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <div className="flex flex-wrap items-center gap-2">
        {confirming ? (
          <>
            <span className="text-sm font-medium">{(players ? T.playerConfirmSend : T.confirmSend)(recipients)}</span>
            <Button disabled={pending} onClick={send}>
              {T.confirmYes}
            </Button>
            <Button variant="ghost" disabled={pending} onClick={() => setConfirming(false)}>
              {t.common.cancel}
            </Button>
          </>
        ) : (
          <>
            <Button disabled={pending || !mailConfigured || !filled || recipients === 0} onClick={() => setConfirming(true)}>
              {T.send}
            </Button>
            <Button variant="secondary" disabled={pending || !mailConfigured || !filled || audience.length === 0} onClick={test}>
              {T.test}
            </Button>
          </>
        )}
      </div>
    </Card>
  );
}

/** Lädt die Seite neu, solange eine Nachricht noch verschickt wird (Fortschritt im Verlauf) */
export function ProgressRefresh() {
  const router = useRouter();
  useEffect(() => {
    const id = window.setInterval(() => router.refresh(), 3000);
    return () => window.clearInterval(id);
  }, [router]);
  return null;
}
