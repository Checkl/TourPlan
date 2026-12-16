import "server-only";

// Bild-Uploads (Urkunden-Logo und -Hintergrund): Typ anhand des Inhalts prüfen, nur von der eigenen Seite

const SIGNATURES: Record<string, (b: Uint8Array) => boolean> = {
  "image/png": (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  "image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/webp": (b) => String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP",
};

/** Bildtyp aus den ersten Bytes (null = kein PNG/JPEG/WebP) */
export function detectImageType(bytes: Uint8Array): string | null {
  return Object.keys(SIGNATURES).find((k) => SIGNATURES[k](bytes)) ?? null;
}

/** Schreibzugriffe nur von der eigenen Seite (Schutz gegen fremde Formulare) */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  return !!origin && !!host && new URL(origin).host === host;
}

export type UploadResult = { bytes: Uint8Array<ArrayBuffer>; type: string } | { error: "failed" | "size" | "type" };

/** Bild aus dem Formularfeld lesen und prüfen */
export async function readImageUpload(req: Request, field: string, maxBytes: number): Promise<UploadResult> {
  const form = await req.formData().catch(() => null);
  const file = form?.get(field);
  if (!(file instanceof File)) return { error: "failed" };
  if (file.size > maxBytes) return { error: "size" };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = detectImageType(bytes);
  if (!type) return { error: "type" };
  return { bytes, type };
}

/** Gespeichertes Bild ausliefern */
export function imageResponse(bytes: Uint8Array, type: string): Response {
  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": type, "Cache-Control": "private, no-cache", "X-Content-Type-Options": "nosniff" },
  });
}
