// Bestätigungs-PINs der Teams (rein, auch im Browser nutzbar)

export const PIN_MIN = 3;
export const PIN_MAX = 8;
export const PIN_DEFAULT = 4;

/** Neuer PIN aus Ziffern; schon vergebene werden vermieden, solange genug freie übrig sind */
export function newPin(length: number, taken: ReadonlySet<string>, random: (max: number) => number): string {
  const draw = () => Array.from({ length }, () => random(10)).join("");
  let pin = draw();
  for (let i = 0; i < 100 && taken.has(pin); i++) pin = draw();
  return pin;
}

/** Fehlt der PIN oder passt er nicht mehr zur eingestellten Länge? */
export const pinOutdated = (pin: string | null, length: number) => !pin || pin.length !== length;

/** Seiten, deren eingegebener PIN nicht stimmt */
export function wrongPins(entered: { a: string; b: string }, expected: { a: string; b: string }): ("a" | "b")[] {
  return (["a", "b"] as const).filter((s) => entered[s].replace(/\s/g, "") !== expected[s]);
}
