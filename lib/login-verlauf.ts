/**
 * Anmeldungen von Inhabern und Mitwirkenden als Ereignis je Firma.
 * Ablage: das bestehende Änderungsprotokoll (Sheet audit_log), Aktion `login`.
 * Zeitpunkt (`at`), E-Mail (`actor_email`), Art (im Text `summary`: „angemeldet · link|code|invite“).
 *
 * Nur Kunden-Anmeldungen (Anmeldelink, Code, Einladung angenommen) rufen das auf.
 * Der Inhaber-Login per Support-Link (`/auth/owner-login`) und die Vorschau rufen
 * es nicht auf und erscheinen deshalb nicht.
 * Ein Fehler beim Schreiben darf die Anmeldung nicht abbrechen.
 */
import { clipSummary, formatAuditWhen, type AuditEvent, type AuditRole } from "@/lib/audit-log";
import { recordAudit } from "@/lib/audit-store";
import { logError } from "@/lib/log-error";
import { listMembershipsByMember } from "@/lib/membership-store";
import { listEntitiesByEmail } from "@/lib/store";

export type LoginKind = "link" | "code" | "invite";
export const LOGIN_ACTION = "login";

export type LoginTarget = { entityId: string; ownerEmail: string; role: AuditRole };

/** Firmen, für die eine Anmeldung dieser Adresse gilt: eigene Firmen und aktive Mitwirkungen. */
export function loginTargets(
  email: string,
  owned: readonly { entityId: string; userEmail: string }[],
  memberships: readonly { entityId: string; ownerEmail: string; memberEmail: string; status: string }[],
): LoginTarget[] {
  const me = email.trim().toLowerCase();
  const out = new Map<string, LoginTarget>();
  if (!me) return [];
  for (const entity of owned) {
    if (entity.userEmail.trim().toLowerCase() !== me || !entity.entityId.trim()) continue;
    out.set(entity.entityId, { entityId: entity.entityId, ownerEmail: me, role: "owner" });
  }
  for (const row of memberships) {
    if (row.memberEmail.trim().toLowerCase() !== me || row.status !== "active" || !row.entityId.trim()) continue;
    if (!out.has(row.entityId)) {
      out.set(row.entityId, { entityId: row.entityId, ownerEmail: row.ownerEmail.trim().toLowerCase(), role: "member" });
    }
  }
  return [...out.values()];
}

export type LoginDeps = {
  owned(email: string): Promise<{ entityId: string; userEmail: string }[]>;
  memberships(email: string): Promise<{ entityId: string; ownerEmail: string; memberEmail: string; status: string }[]>;
  write(input: { actorEmail: string; actorRole: AuditRole; ownerEmail: string; entityId: string; kind: LoginKind; at?: string }): Promise<unknown>;
};

const realDeps: LoginDeps = {
  owned: (email) => listEntitiesByEmail(email),
  memberships: (email) => listMembershipsByMember(email),
  write: (input) =>
    recordAudit({
      at: input.at,
      actorEmail: input.actorEmail,
      actorRole: input.actorRole,
      ownerEmail: input.ownerEmail,
      entityId: input.entityId,
      action: LOGIN_ACTION,
      moduleIds: "",
      summary: clipSummary("angemeldet · " + input.kind),
    }),
};

/** Schreibt je Firma ein Anmelde-Ereignis. Wirft nie. Gibt die Zahl der geschriebenen Firmen zurück. */
export async function recordLogin(
  input: { email: string; kind: LoginKind; at?: string },
  deps: LoginDeps = realDeps,
): Promise<number> {
  const email = input.email.trim().toLowerCase();
  if (!email) return 0;
  let written = 0;
  try {
    // Beide Quellen getrennt: fällt eine aus, zählt die andere trotzdem.
    const [owned, memberships] = await Promise.all([
      deps.owned(email).catch((error) => {
        logError("[login-verlauf] eigene Firmen nicht geladen", error);
        return [];
      }),
      deps.memberships(email).catch((error) => {
        logError("[login-verlauf] Mitwirkungen nicht geladen", error);
        return [];
      }),
    ]);
    for (const target of loginTargets(email, owned, memberships)) {
      try {
        await deps.write({ actorEmail: email, actorRole: target.role, ownerEmail: target.ownerEmail, entityId: target.entityId, kind: input.kind, at: input.at });
        written += 1;
      } catch (error) {
        logError("[login-verlauf] nicht geschrieben", error);
      }
    }
  } catch (error) {
    logError("[login-verlauf] Firmen nicht geladen", error);
  }
  return written;
}

export function isLoginEvent(event: Pick<AuditEvent, "action">): boolean {
  return event.action === LOGIN_ACTION;
}

/** Anzeigezeile im Verlauf: „angemeldet“. */
export const LOGIN_LINE = "angemeldet";

/** Letzte Anmeldung je Person (Mail klein geschrieben), „TT.MM.JJJJ HH:MM“ in Berliner Zeit. */
export function lastLoginByActor(events: readonly AuditEvent[]): Map<string, string> {
  const sorted = [...events].filter(isLoginEvent).sort((a, b) => b.at.localeCompare(a.at));
  const out = new Map<string, string>();
  for (const event of sorted) {
    const key = event.actorEmail.trim().toLowerCase();
    if (!key || out.has(key)) continue;
    const when = formatAuditWhen(event.at);
    if (when) out.set(key, when);
  }
  return out;
}

/** Text in der Mitwirkenden-Karte. */
export function lastLoginText(when: string | undefined): string {
  return when ? "zuletzt angemeldet: " + when : "noch nicht angemeldet";
}
