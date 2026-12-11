/**
 * Befristete Nur-Lese-Ansicht auf das Konto der Firma aus `czichos-case.ts`.
 *
 * - Der Admin-Endpunkt (Modus `preview-link`) stellt einen signierten Link aus.
 *   Er gilt wenige Minuten und nur für genau diese Adresse.
 * - `/api/preview/start` setzt dafür den Cookie `gobd_preview` (höchstens zwei
 *   Stunden) und einen lesbaren Marker für das Banner.
 * - `proxy.ts` sperrt jede Anfrage mit diesem Cookie zentral auf Lesen
 *   (`previewRequestAllowed`). Es gibt keine Prüfung je Knopf.
 * - Es wird nie eine Anmelde-Mail versendet und kein `gobd_session` gesetzt.
 *
 * Signiert mit demselben Geheimnis wie die Sitzungen (MAGIC_LINK_SECRET),
 * mit eigenem Präfix, damit weder Sitzungs- noch Magic-Tokens als Vorschau gelten.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { customerMailOrigin, getMagicLinkSecret } from "@/lib/env";
import { CASE_OWNER } from "@/lib/czichos-case";

export const PREVIEW_COOKIE = "gobd_preview";
export const PREVIEW_MARKER_COOKIE = "gobd_preview_ro";
export const PREVIEW_MAX_SESSION_MINUTES = 120;
export const PREVIEW_DEFAULT_SESSION_MINUTES = 60;
export const PREVIEW_MAX_LINK_MINUTES = 60;
export const PREVIEW_DEFAULT_LINK_MINUTES = 15;

type PreviewPayload = {
  typ: "preview-link" | "preview";
  email: string;
  iat: number;
  /** Ablauf des Links bzw. der Sitzung, Unix-Millisekunden. */
  exp: number;
  /** Nur im Link: Ende der Sitzung. */
  sessionExp?: number;
};

function signature(body: string): string {
  return createHmac("sha256", getMagicLinkSecret()).update(`preview-v1.${body}`).digest("base64url");
}

function sign(payload: PreviewPayload): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${body}.${signature(body)}`;
}

function verify(token: string | undefined | null, typ: PreviewPayload["typ"], now: number): PreviewPayload | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = Buffer.from(signature(body));
  const given = Buffer.from(sig);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as PreviewPayload;
    if (payload.typ !== typ) return null;
    if (payload.email !== CASE_OWNER) return null;
    if (!Number.isFinite(payload.exp) || payload.exp < now) return null;
    return payload;
  } catch {
    return null;
  }
}

function clampMinutes(value: unknown, fallback: number, max: number): number {
  const n = typeof value === "number" && Number.isFinite(value) ? Math.floor(value) : fallback;
  return Math.min(Math.max(n, 1), max);
}

export function createPreviewLink(
  input: { linkMinutes?: unknown; sessionMinutes?: unknown },
  now = Date.now(),
): { url: string; linkExpiresAt: string; sessionMinutes: number } {
  const linkMinutes = clampMinutes(input.linkMinutes, PREVIEW_DEFAULT_LINK_MINUTES, PREVIEW_MAX_LINK_MINUTES);
  const sessionMinutes = clampMinutes(input.sessionMinutes, PREVIEW_DEFAULT_SESSION_MINUTES, PREVIEW_MAX_SESSION_MINUTES);
  const token = sign({
    typ: "preview-link",
    email: CASE_OWNER,
    iat: now,
    exp: now + linkMinutes * 60_000,
    sessionExp: now + sessionMinutes * 60_000,
  });
  return {
    url: `${customerMailOrigin()}/api/preview/start?t=${encodeURIComponent(token)}`,
    linkExpiresAt: new Date(now + linkMinutes * 60_000).toISOString(),
    sessionMinutes,
  };
}

/** Sitzungs-Cookie aus einem gültigen Link. Ende = Ablauf der Sitzung, nie später als 2 Stunden nach Ausstellung. */
export function sessionFromPreviewLink(
  token: string | null,
  now = Date.now(),
): { cookie: string; expiresAt: number } | null {
  const link = verify(token, "preview-link", now);
  if (!link) return null;
  const sessionExp = Math.min(link.sessionExp ?? 0, link.iat + PREVIEW_MAX_SESSION_MINUTES * 60_000);
  if (!Number.isFinite(sessionExp) || sessionExp <= now) return null;
  return { cookie: sign({ typ: "preview", email: CASE_OWNER, iat: now, exp: sessionExp }), expiresAt: sessionExp };
}

/** Adresse der Vorschau-Sitzung, sonst null. Kein Widerrufs-Abgleich: die Sitzung endet mit ihrer Frist. */
export function previewSessionEmail(token: string | undefined | null, now = Date.now()): string | null {
  return verify(token, "preview", now)?.email ?? null;
}
