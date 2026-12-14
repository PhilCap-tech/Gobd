import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { MAGIC_TTL_MS } from "@/lib/auth";
import { getMagicLinkSecret } from "@/lib/env";
import {
  claimMailLinkUseByHash,
  isMailLinkUsedByHash,
  mailLinkTokenHash,
  mailLinkTokenStore,
  mailLinkUsedMarkerHash,
} from "@/lib/mail-link-token-store";

/**
 * Sechsstelliger Anmeldecode aus der Anmeldemail, als Alternative zum Link.
 * Er gilt wie der Link 24 Stunden und ist genau einmal verwendbar. Code und
 * Link derselben Mail teilen sich den Einmal-Marker: wer einen benutzt,
 * verbraucht den anderen.
 *
 * Gespeichert wird nie der Code und nie die Adresse, nur ein HMAC über
 * Code-ID, Adresse und Code (Schlüssel: MAGIC_LINK_SECRET). Der Datensatz
 * liegt unter dem SHA-256 der Adresse; pro Adresse gilt der Code der
 * letzten versendeten Mail.
 *
 * Versuche werden atomar mit Create-only-Markern gezählt, bevor der Code
 * geprüft wird. Je Code höchstens `LOGIN_CODE_MAX_ATTEMPTS`, je Adresse und
 * Stunde höchstens `LOGIN_CODE_EMAIL_HOURLY_CAP` Prüfungen. Ohne Datensatz
 * zu einer Adresse wird nichts gespeichert.
 */
export const LOGIN_CODE_LENGTH = 6;
export const LOGIN_CODE_MAX_ATTEMPTS = 5;
export const LOGIN_CODE_EMAIL_HOURLY_CAP = 10;
const HOUR_MS = 60 * 60 * 1000;

/**
 * Warum ein Code nicht passte. Nur für den internen Alarm; die Antwort an den
 * Browser bleibt für alle Fälle gleich.
 */
export type LoginCodeFailure =
  | { reason: "unbekannt" }
  | { reason: "abgelaufen" }
  | { reason: "falsch"; attempt: number }
  | { reason: "gesperrt" }
  | { reason: "benutzt" };

export type LoginCodeResult =
  | { state: "ok"; email: string }
  | ({ state: "invalid" } & Partial<LoginCodeFailure>)
  | { state: "limited" };

export function newLoginCode(): string {
  return String(randomInt(0, 10 ** LOGIN_CODE_LENGTH)).padStart(LOGIN_CODE_LENGTH, "0");
}

/** Leerzeichen, Bindestriche und Punkte sind erlaubt (Kopieren aus der Mail). Sonst genau sechs Ziffern. */
export function normalizeLoginCode(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const compact = input.replace(/[\s\-.]/g, "");
  return /^\d{6}$/.test(compact) ? compact : null;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function recordKey(email: string): string {
  return mailLinkTokenHash(`logincode:${normalizeEmail(email)}`);
}

function codeMac(codeId: string, email: string, code: string): string {
  return createHmac("sha256", getMagicLinkSecret())
    .update(`logincode:${codeId}:${normalizeEmail(email)}:${code}`)
    .digest("hex");
}

function macEquals(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  return left.length === right.length && timingSafeEqual(left, right);
}

type CodeRecord = {
  purpose: "logincode";
  codeId: string;
  mac: string;
  exp: number;
  /** Schlüssel des Einmal-Markers des Links aus derselben Mail. */
  usedKey: string;
};

function parseRecord(raw: string | null): CodeRecord | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<CodeRecord>;
    if (
      value.purpose !== "logincode" ||
      typeof value.codeId !== "string" ||
      typeof value.mac !== "string" ||
      typeof value.usedKey !== "string" ||
      typeof value.exp !== "number" ||
      !Number.isFinite(value.exp)
    ) {
      return null;
    }
    return value as CodeRecord;
  } catch {
    return null;
  }
}

/**
 * Hinterlegt den Code der soeben versendeten Anmeldemail. Der Link gehört
 * zum selben Einmal-Marker. Ein früherer Code dieser Adresse wird ersetzt.
 */
export async function saveLoginCode(input: {
  email: string;
  code: string;
  linkToken: string;
  now?: number;
}): Promise<boolean> {
  const email = normalizeEmail(input.email);
  const code = normalizeLoginCode(input.code);
  const usedKey = mailLinkUsedMarkerHash(input.linkToken);
  if (!email || !code || !usedKey) return false;
  const now = input.now ?? Date.now();
  const codeId = randomBytes(16).toString("hex");
  const body = JSON.stringify({
    purpose: "logincode",
    codeId,
    mac: codeMac(codeId, email, code),
    exp: now + MAGIC_TTL_MS,
    usedKey,
  } satisfies CodeRecord);
  const store = mailLinkTokenStore();
  const key = recordKey(email);
  const written = await store.write(key, body);
  if (written === "created") return true;
  return store.replace(key, body);
}

/** Zählt einen Versuch atomar. Liefert die Nummer (1-basiert) oder 0, sobald alle Plätze vergeben sind. */
async function claimAttemptNumber(scope: string, cap: number): Promise<number> {
  const store = mailLinkTokenStore();
  for (let slot = 0; slot < cap; slot += 1) {
    const written = await store.write(
      mailLinkTokenHash(`logincode-try:${scope}:${slot}`),
      JSON.stringify({ purpose: "logincode-try", slot }),
    );
    if (written === "created") return slot + 1;
  }
  return 0;
}

/** Höchstens `cap` Aufrufe je Bereich und Stunde. Gleicher Speicher wie die Codeversuche. */
export const LOGIN_RATE_HOURLY_CAPS = {
  /** Anfordern: Link und Code je Adresse. */
  requestEmail: 8,
  /** Anfordern je Netzadresse. */
  requestIp: 20,
  /** Code prüfen je Netzadresse. */
  codeIp: 30,
} as const;

/**
 * Zählt einen Aufruf gegen eine Stundengrenze. true = noch erlaubt.
 * Der Schlüssel ist nur ein Hash; Adresse und IP werden nie gespeichert.
 */
export async function claimLoginRateSlot(
  area: keyof typeof LOGIN_RATE_HOURLY_CAPS,
  subject: string,
  now = Date.now(),
): Promise<boolean> {
  const key = subject.trim().toLowerCase();
  if (!key) return true;
  const slot = await claimAttemptNumber(
    `rate:${area}:${mailLinkTokenHash(key)}:${Math.floor(now / HOUR_MS)}`,
    LOGIN_RATE_HOURLY_CAPS[area],
  );
  return slot > 0;
}

/**
 * Sekunden bis zur nächsten vollen Stunde. Die Stundengrenzen zählen je Stundenfenster,
 * danach sind sie wieder frei. Grundlage für Retry-After.
 */
export function loginRateRetryAfterSeconds(now = Date.now()): number {
  return Math.max(1, Math.ceil((HOUR_MS - (now % HOUR_MS)) / 1000));
}

/** Erste Adresse aus x-forwarded-for, sonst x-real-ip. Leer, wenn keine bekannt ist. */
export function requestClientIp(headers: { get(name: string): string | null }): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  return forwarded || headers.get("x-real-ip")?.trim() || "";
}

/**
 * Prüft Adresse und Code und verbraucht beim Treffer den gemeinsamen
 * Einmal-Marker. Jeder Fehlschlag sieht für den Aufrufer gleich aus.
 */
export async function consumeLoginCode(input: {
  email: string;
  code: unknown;
  now?: number;
}): Promise<LoginCodeResult> {
  const email = normalizeEmail(input.email);
  const code = normalizeLoginCode(input.code);
  if (!email || !email.includes("@") || !code) return { state: "invalid" };
  const now = input.now ?? Date.now();

  const store = mailLinkTokenStore();
  const record = parseRecord(await store.read(recordKey(email)));
  if (!record) return { state: "invalid", reason: "unbekannt" };
  if (record.exp < now) return { state: "invalid", reason: "abgelaufen" };

  const hourly = await claimAttemptNumber(
    `email:${mailLinkTokenHash(email)}:${Math.floor(now / HOUR_MS)}`,
    LOGIN_CODE_EMAIL_HOURLY_CAP,
  );
  if (hourly === 0) return { state: "limited" };
  const attempt = await claimAttemptNumber(`code:${record.codeId}`, LOGIN_CODE_MAX_ATTEMPTS);
  if (attempt === 0) return { state: "invalid", reason: "gesperrt" };

  if (!macEquals(codeMac(record.codeId, email, code), record.mac)) {
    return { state: "invalid", reason: "falsch", attempt };
  }
  if (await isMailLinkUsedByHash(record.usedKey)) return { state: "invalid", reason: "benutzt" };
  if (!(await claimMailLinkUseByHash(record.usedKey, now))) return { state: "invalid", reason: "benutzt" };
  return { state: "ok", email };
}
