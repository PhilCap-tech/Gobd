/**
 * Interne Alarm-Mails zu Kundenaktivität (bisher: Anmeldung). Gleicher Empfänger
 * und gleicher Weg wie die Inhaber-Hinweise ({@link CHECKOUT_NOTICE_TO}, Mail-Ledger,
 * Versand nach der Antwort). Jede Mail nennt die Kunden-E-Mail, soweit bekannt,
 * aber nie Kundeninhalt (keine Antworten, Gründe-Texte, Firmendaten).
 *
 * Ausgenommen sind Testadressen (gobd-test, delivered@resend.dev, example.*, die
 * Adressen der Inhaber-Hinweise). Für einen Live-Test hebt die Env
 * `ACTIVITY_ALERT_TEST_ALLOW` (kommagetrennte, exakte Adressen) den Ausschluss
 * nur für diese Adressen auf. Leer heißt: keine Ausnahme.
 *
 * Ein Fehler hier bricht nie die Kundenanfrage: alles läuft nach der Antwort,
 * mit try/catch. Entprellt wird über das Mail-Ledger (`windowMs`).
 */
import { CHECKOUT_NOTICE_TO } from "@/lib/checkout-notice";
import { formatBerlinDateTime } from "@/lib/delivery-templates";
import { scheduleLeadNoticeAfterResponse } from "@/lib/lead-notice";
import { automatedRunForbidsLiveWrites } from "@/lib/live-write-guard";
import { sendDedupedEmail } from "@/lib/mail-dedupe";
import { escapeHtml } from "@/lib/mail-layout";
import { isOwnerNoticeTestEmail } from "@/lib/owner-notice";

/** Format der Kennung im Button der Kundenmail: `/login?ref=km-czichos-1412`. */
export const ACTIVITY_REF_PATTERN = /^km-[a-z0-9]+-\d{4}(-\d+)?$/;

export function validActivityRef(value: unknown): string {
  return typeof value === "string" && ACTIVITY_REF_PATTERN.test(value) ? value : "";
}

export const ACTIVITY_DEBOUNCE_MS = 10 * 60 * 1000;
/** Gleiche Dauer wie die Mailsperre der Anmeldung. */
export const ACTIVITY_SHORT_WINDOW_MS = 60 * 1000;

export type ActivityAlertKind =
  | "mail-click"
  | "login-requested"
  | "login-ok"
  | "login-failed";

export type ActivityAlertInput = {
  kind: ActivityAlertKind;
  /** Kurzer Titel, z. B. „Mail-Link geklickt“. */
  title: string;
  email?: string | null;
  /** Schlüssel für das Entprellen innerhalb der Art, z. B. Adresse oder ref plus Grund. */
  anchor: string;
  windowMs: number;
  /** Weitere technische Fakten (Bezeichnung, Wert). Nie Kundeninhalt. */
  facts?: [string, string][];
  at?: number | null;
};

let testMode = false;
let queuedForTest = 0;

/** Nur Checks: erlaubt den (gestubbten) Versand während eines automatisierten Laufs. */
export function setActivityAlertTestMode(enabled: boolean): void {
  testMode = enabled;
  queuedForTest = 0;
}

export function activityAlertsQueuedForTest(): number {
  return queuedForTest;
}

function oneLine(value: string | null | undefined): string {
  return (value ?? "").replace(/[\r\n\u0000]+/g, " ").replace(/\s+/g, " ").trim();
}

/** Exakte Adressen aus `ACTIVITY_ALERT_TEST_ALLOW`, klein geschrieben. */
export function activityAlertAllowList(raw = process.env.ACTIVITY_ALERT_TEST_ALLOW ?? ""): string[] {
  return raw
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry.includes("@"));
}

const TEST_LOCAL_PATTERN = /^(gobd-test|delivered)(\+[^@\s]*)?$/;

/** Testadressen und die eigene Inhaber-Adresse. */
export function isActivityTestEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  const at = normalized.lastIndexOf("@");
  if (at <= 0) return false;
  const local = normalized.slice(0, at);
  const domain = normalized.slice(at + 1);
  if (normalized === CHECKOUT_NOTICE_TO.toLowerCase()) return true;
  if (domain === "mail.grokbot.com" && TEST_LOCAL_PATTERN.test(local)) return true;
  if (domain === "resend.dev" || domain.endsWith(".resend.dev")) return true;
  if (
    domain === "example.com" ||
    domain.endsWith(".example.com") ||
    domain === "test" ||
    domain.endsWith(".test") ||
    domain === "example.test" ||
    domain === "example.invalid"
  ) {
    return true;
  }
  return isOwnerNoticeTestEmail(normalized);
}

/** Ob für diese Adresse ein Alarm gehen darf. Ohne bekannte Adresse: ja. */
export function activityAlertDue(email: string | null | undefined): boolean {
  const normalized = oneLine(email).toLowerCase();
  if (!normalized) return true;
  if (activityAlertAllowList().includes(normalized)) return true;
  return !isActivityTestEmail(normalized);
}

export function buildActivityAlertMail(input: ActivityAlertInput): {
  subject: string;
  text: string;
  html: string;
} {
  const email = oneLine(input.email).toLowerCase();
  const facts: [string, string][] = [["Ereignis", oneLine(input.title)]];
  if (email) facts.push(["E-Mail", email]);
  for (const [label, value] of input.facts ?? []) {
    const clean = oneLine(value);
    if (clean) facts.push([oneLine(label), clean]);
  }
  const at = typeof input.at === "number" && Number.isFinite(input.at) ? new Date(input.at) : new Date();
  facts.push(["Zeit (Europe/Berlin)", formatBerlinDateTime(at)]);
  const ref = (input.facts ?? []).find(([label]) => label === "ref")?.[1] ?? "";
  const tail = email || oneLine(ref);
  return {
    subject: oneLine(`[GoBD] ${input.title}${tail ? `: ${tail}` : ""}`).slice(0, 180),
    text: [oneLine(input.title), "", ...facts.map(([k, v]) => `${k}: ${v}`)].join("\n"),
    html: `<p>${escapeHtml(oneLine(input.title))}</p><p>${facts
      .map(([k, v]) => `${escapeHtml(k)}: ${escapeHtml(v)}`)
      .join("<br />")}</p>`,
  };
}

/** Sendet den Alarm oder überspringt ihn. Wirft nicht. */
export async function sendActivityAlert(input: ActivityAlertInput): Promise<{ sent: boolean; skipped?: boolean }> {
  try {
    if (!activityAlertDue(input.email)) return { sent: false, skipped: true };
    if (automatedRunForbidsLiveWrites() && !testMode) return { sent: false, skipped: true };
    const mail = buildActivityAlertMail(input);
    const result = await sendDedupedEmail({
      dedupeKey: `activity-alert:${input.kind}:${oneLine(input.anchor).toLowerCase()}`,
      windowMs: input.windowMs,
      to: CHECKOUT_NOTICE_TO,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
    });
    return { sent: Boolean(result.sent) };
  } catch (error) {
    console.error("[activity-alert] nicht gesendet", error instanceof Error ? error.name : "error");
    return { sent: false };
  }
}

/** Plant den Alarm nach der Antwort. Wirft nie in den Kundenfluss. */
export function queueActivityAlert(input: ActivityAlertInput): void {
  try {
    if (!activityAlertDue(input.email)) return;
    queuedForTest += 1;
    scheduleLeadNoticeAfterResponse(async () => {
      await sendActivityAlert(input);
    });
  } catch (error) {
    console.error("[activity-alert] nicht geplant", error instanceof Error ? error.name : "error");
  }
}

/* ---------- Anmeldung ---------- */

export type LoginFailReason =
  | "abgelaufen"
  | "ungültig"
  | "benutzt"
  | "Code falsch"
  | "Code gesperrt"
  | "Rate-Limit";

/** Mail-Klick: nur mit gültigem ref. Entprellt je ref. */
export function queueMailClickAlert(ref: unknown): void {
  const valid = validActivityRef(ref);
  if (!valid) return;
  queueActivityAlert({
    kind: "mail-click",
    title: "Mail-Link geklickt",
    anchor: valid,
    windowMs: ACTIVITY_DEBOUNCE_MS,
    facts: [["ref", valid]],
  });
}

export function queueLoginRequestedAlert(input: {
  email: string;
  /** Wie der Versand ausging: gesendet, Sperre (60 s), fehlgeschlagen. */
  delivery: string;
  ref?: unknown;
}): void {
  const ref = validActivityRef(input.ref);
  queueActivityAlert({
    kind: "login-requested",
    title: "Anmeldelink und Code angefordert",
    email: input.email,
    anchor: input.email,
    windowMs: ACTIVITY_SHORT_WINDOW_MS,
    facts: [["Versand", input.delivery], ...(ref ? ([["ref", ref]] as [string, string][]) : [])],
  });
}

export function queueLoginOkAlert(input: { email: string; via: "Link" | "Code" }): void {
  queueActivityAlert({
    kind: "login-ok",
    title: "Anmeldung erfolgreich",
    email: input.email,
    anchor: `${input.email}:${input.via}`,
    windowMs: ACTIVITY_SHORT_WINDOW_MS,
    facts: [["Weg", input.via]],
  });
}

export function queueLoginFailedAlert(input: {
  email?: string | null;
  via: "Link" | "Code" | "Anfordern";
  reason: LoginFailReason;
  /** Nur bei „Code falsch“: Versuch n von max. */
  attempt?: { n: number; max: number };
}): void {
  const email = oneLine(input.email).toLowerCase();
  queueActivityAlert({
    kind: "login-failed",
    title: "Anmeldung fehlgeschlagen",
    email,
    anchor: `${email || "unbekannt"}:${input.via}:${input.reason}`,
    windowMs: ACTIVITY_DEBOUNCE_MS,
    facts: [
      ["Weg", input.via],
      ["Grund", input.reason],
      ...(input.attempt ? ([["Versuch", `${input.attempt.n}/${input.attempt.max}`]] as [string, string][]) : []),
    ],
  });
}

/**
 * Echte Seitennavigation auf /login. Ein Server-Component sieht die Methode nicht;
 * HEAD und Scanner fallen über Accept (text/html), Fetch-Metadaten und
 * Scanner-Kennung heraus, Next-Prefetch über seine Header.
 */
export function isRealLoginNavigation(headers: { get(name: string): string | null }): boolean {
  const has = (name: string) => headers.get(name) !== null;
  if (has("next-router-prefetch") || has("rsc") || has("next-router-state-tree")) return false;
  for (const name of ["purpose", "sec-purpose", "x-purpose", "x-moz"]) {
    if ((headers.get(name) ?? "").toLowerCase().includes("prefetch")) return false;
  }
  const mode = headers.get("sec-fetch-mode");
  if (mode !== null && mode.toLowerCase() !== "navigate") return false;
  const dest = headers.get("sec-fetch-dest");
  if (dest !== null && dest.toLowerCase() !== "document") return false;
  return (headers.get("accept") ?? "").toLowerCase().includes("text/html");
}
