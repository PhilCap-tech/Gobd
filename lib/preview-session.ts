/**
 * Befristete Nur-Lese-Ansicht auf das echte Konto der Firma aus `czichos-case.ts`
 * (Inhaber-Sitzung, Zustimmung der Kundin liegt vor).
 *
 * - Der Admin-Endpunkt (Modus `owner-preview-link`) stellt einen Einmal-Link aus:
 *   zufällige ID im privaten Link-Speicher, beim ersten Öffnen verbraucht
 *   (create-only Marker). Gültigkeit höchstens 2 Stunden, nur für diese Adresse.
 * - `/api/preview/start` setzt dafür den Cookie `gobd_preview` (Rest der Frist,
 *   nie länger als 2 Stunden ab Ausstellung) und einen lesbaren Marker für das Banner.
 * - `proxy.ts` sperrt jede Anfrage mit diesem Cookie zentral auf Lesen
 *   (`previewRequestAllowed` in `preview-guard.ts`). Keine Prüfung je Knopf.
 * - Es wird nie eine Mail an die Adresse gesendet und kein `gobd_session` gesetzt.
 *
 * Der Sitzungs-Cookie ist mit demselben Geheimnis wie die Sitzungen signiert
 * (MAGIC_LINK_SECRET), mit eigenem Präfix: Sitzungs- und Magic-Tokens gelten
 * nicht als Vorschau.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { customerMailOrigin, getMagicLinkSecret } from "@/lib/env";
import { CASE_OWNER } from "@/lib/czichos-case";
import { claimMailLinkTokenUse, isMailLinkTokenUsed, loadMailLinkToken, newOpaqueMailLinkToken, saveMailLinkToken } from "@/lib/mail-link-token-store";

export const PREVIEW_COOKIE = "gobd_preview";
export const PREVIEW_MARKER_COOKIE = "gobd_preview_ro";
export const PREVIEW_LINK_PURPOSE = "owner-preview";
export const PREVIEW_MAX_SESSION_MINUTES = 120;
export const PREVIEW_DEFAULT_SESSION_MINUTES = 60;
export const PREVIEW_MAX_LINK_MINUTES = 120;
export const PREVIEW_DEFAULT_LINK_MINUTES = 15;

type PreviewPayload = { typ: "preview"; email: string; iat: number; exp: number };

function signature(body: string): string {
  return createHmac("sha256", getMagicLinkSecret()).update(`preview-v1.${body}`).digest("base64url");
}

function sign(payload: PreviewPayload): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${body}.${signature(body)}`;
}

function verify(token: string | undefined | null, now: number): PreviewPayload | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = Buffer.from(signature(body));
  const given = Buffer.from(sig);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as PreviewPayload;
    if (payload.typ !== "preview" || payload.email !== CASE_OWNER) return null;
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

/** Einmal-Link. Null, wenn der Link-Speicher nicht schreibt. */
export async function createPreviewLink(
  input: { linkMinutes?: unknown; sessionMinutes?: unknown },
  now = Date.now(),
): Promise<{ url: string; linkExpiresAt: string; sessionMinutes: number; singleUse: true } | null> {
  const linkMinutes = clampMinutes(input.linkMinutes, PREVIEW_DEFAULT_LINK_MINUTES, PREVIEW_MAX_LINK_MINUTES);
  const sessionMinutes = clampMinutes(input.sessionMinutes, PREVIEW_DEFAULT_SESSION_MINUTES, PREVIEW_MAX_SESSION_MINUTES);
  const token = newOpaqueMailLinkToken();
  const saved = await saveMailLinkToken(token, {
    purpose: PREVIEW_LINK_PURPOSE,
    email: CASE_OWNER,
    exp: now + linkMinutes * 60_000,
    sessionExp: now + sessionMinutes * 60_000,
    iat: now,
  });
  if (!saved) return null;
  return {
    url: `${customerMailOrigin()}/api/preview/start?t=${encodeURIComponent(token)}`,
    linkExpiresAt: new Date(now + linkMinutes * 60_000).toISOString(),
    sessionMinutes,
    singleUse: true,
  };
}

type LinkRecordTimes = { exp: number; sessionExp: number; iat: number };

/** Prüft den Link-Eintrag ohne ihn zu verbrauchen. */
async function validLinkRecord(token: string | null, now: number): Promise<LinkRecordTimes | null> {
  if (!token) return null;
  const record = await loadMailLinkToken(token);
  if (!record || record.purpose !== PREVIEW_LINK_PURPOSE || record.email !== CASE_OWNER) return null;
  const { exp, sessionExp, iat } = record as { exp?: unknown; sessionExp?: unknown; iat?: unknown };
  if (typeof exp !== "number" || typeof sessionExp !== "number" || typeof iat !== "number") return null;
  if (exp < now) return null;
  const end = Math.min(sessionExp, iat + PREVIEW_MAX_SESSION_MINUTES * 60_000);
  if (!Number.isFinite(end) || end <= now) return null;
  return { exp, sessionExp, iat };
}

/**
 * Prüft den Einmal-Link, ohne ihn zu verbrauchen (für die Bestätigungsseite).
 * Ungültig, abgelaufen oder bereits verwendet liefert false.
 */
export async function previewLinkUsable(token: string | null, now = Date.now()): Promise<boolean> {
  if (!token) return false;
  if (!(await validLinkRecord(token, now))) return false;
  return !(await isMailLinkTokenUsed(token));
}

/**
 * Löst den Link ein und verbraucht ihn. Nur der erste gültige Aufruf liefert eine
 * Sitzung. Ende = Ablauf der Sitzung, nie später als 2 Stunden nach Ausstellung.
 */
export async function sessionFromPreviewLink(
  token: string | null,
  now = Date.now(),
): Promise<{ cookie: string; expiresAt: number } | null> {
  const record = await validLinkRecord(token, now);
  if (!token || !record) return null;
  const end = Math.min(record.sessionExp, record.iat + PREVIEW_MAX_SESSION_MINUTES * 60_000);
  if (!(await claimMailLinkTokenUse(token, now))) return null;
  return { cookie: sign({ typ: "preview", email: CASE_OWNER, iat: now, exp: end }), expiresAt: end };
}

/** Adresse der Vorschau-Sitzung, sonst null. Kein Widerrufs-Abgleich: die Sitzung endet mit ihrer Frist. */
export function previewSessionEmail(token: string | undefined | null, now = Date.now()): string | null {
  return verify(token, now)?.email ?? null;
}

/** True, wenn dieser Request die befristete Nur-Lese-Vorschau ist. Dann darf ein GET nichts schreiben. */
export async function isPreviewSession(): Promise<boolean> {
  try {
    const store = await cookies();
    return previewSessionEmail(store.get(PREVIEW_COOKIE)?.value) !== null;
  } catch {
    return false;
  }
}
