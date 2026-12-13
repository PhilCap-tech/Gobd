/**
 * Einmal-Login-Link des Inhabers für das echte Konto aus `czichos-case.ts`
 * (Admin-Modus `owner-login-link`). Der Link kommt nur in der Admin-Antwort zurück.
 * Es wird nie eine Mail gesendet (dieses Modul importiert keinen Mailversand).
 *
 * - Link: zufällige ID im privaten Link-Speicher (wie Anmeldelinks), höchstens 15 Minuten
 *   gültig, einmal verwendbar (create-only Marker).
 * - `GET /auth/owner-login` zeigt nur eine Bestätigungsseite und verbraucht nichts.
 *   Erst der POST verbraucht den Link und setzt eine normale Sitzung (`gobd_session`).
 * - Die Sitzung läuft höchstens 120 Minuten ab dem Klick. Das Ablaufdatum steht im
 *   signierten Token, ein Cookie lässt sich nicht verlängern. Kein Nur-Lese-Schutz.
 * - Der Link gilt nicht für `/auth/verify` und umgekehrt (eigener Zweck im Speicher).
 */
import { customerMailOrigin } from "@/lib/env";
import { CASE_OWNER } from "@/lib/czichos-case";
import { claimMailLinkTokenUse, isMailLinkTokenUsed, loadMailLinkToken, newOpaqueMailLinkToken, saveMailLinkToken } from "@/lib/mail-link-token-store";

export const OWNER_LOGIN_PURPOSE = "owner-login";
export const OWNER_LOGIN_PATH = "/auth/owner-login";
export const OWNER_LOGIN_MAX_LINK_MINUTES = 15;
export const OWNER_LOGIN_MAX_SESSION_MINUTES = 120;

function clampMinutes(value: unknown, max: number): number {
  const n = typeof value === "number" && Number.isFinite(value) ? Math.floor(value) : max;
  return Math.min(Math.max(n, 1), max);
}

/** Legt den Link an. Null, wenn der Link-Speicher nicht schreibt. */
export async function createOwnerLoginLink(
  input: { linkMinutes?: unknown; sessionMinutes?: unknown },
  now = Date.now(),
): Promise<{ url: string; linkExpiresAt: string; sessionMinutes: number; singleUse: true } | null> {
  const linkMinutes = clampMinutes(input.linkMinutes, OWNER_LOGIN_MAX_LINK_MINUTES);
  const sessionMinutes = clampMinutes(input.sessionMinutes, OWNER_LOGIN_MAX_SESSION_MINUTES);
  const token = newOpaqueMailLinkToken();
  const exp = now + linkMinutes * 60_000;
  const saved = await saveMailLinkToken(token, { purpose: OWNER_LOGIN_PURPOSE, email: CASE_OWNER, exp, sessionMinutes, iat: now });
  if (!saved) return null;
  return {
    url: `${customerMailOrigin()}${OWNER_LOGIN_PATH}?t=${encodeURIComponent(token)}`,
    linkExpiresAt: new Date(exp).toISOString(),
    sessionMinutes,
    singleUse: true,
  };
}

async function validRecord(token: string | null, now: number): Promise<{ sessionMinutes: number } | null> {
  if (!token) return null;
  const record = await loadMailLinkToken(token);
  if (!record || record.purpose !== OWNER_LOGIN_PURPOSE || record.email !== CASE_OWNER) return null;
  const { exp, iat, sessionMinutes } = record as { exp?: unknown; iat?: unknown; sessionMinutes?: unknown };
  if (typeof exp !== "number" || typeof iat !== "number" || typeof sessionMinutes !== "number") return null;
  if (!Number.isFinite(exp) || exp < now || exp - iat > OWNER_LOGIN_MAX_LINK_MINUTES * 60_000) return null;
  return { sessionMinutes: clampMinutes(sessionMinutes, OWNER_LOGIN_MAX_SESSION_MINUTES) };
}

/** Prüft den Link, ohne ihn zu verbrauchen (für die Bestätigungsseite). */
export async function ownerLoginLinkUsable(token: string | null, now = Date.now()): Promise<boolean> {
  if (!token || !(await validRecord(token, now))) return false;
  return !(await isMailLinkTokenUsed(token));
}

/** Verbraucht den Link genau einmal. Nur der erste gültige Aufruf liefert eine Sitzungsdauer. */
export async function consumeOwnerLoginLink(
  token: string | null,
  now = Date.now(),
): Promise<{ email: string; sessionMs: number } | null> {
  const record = await validRecord(token, now);
  if (!token || !record) return null;
  if (!(await claimMailLinkTokenUse(token, now))) return null;
  return { email: CASE_OWNER, sessionMs: record.sessionMinutes * 60_000 };
}
