/**
 * Darf im Fragebogen schon auf „Person einladen“ verwiesen werden?
 * Ja, wenn das Konto laut Einladungs-Sperre einladen darf (Bestellung abgeschlossen,
 * Bestands-, Comp- und DS24-Konten) oder an der Firma schon Mitwirkende aktiv sind.
 * Sonst bleibt der Satz „nach dem Abschluss Ihrer Bestellung“. Im Zweifel (Fehler
 * beim Laden) gilt der Satz vor der Zahlung.
 */
import { logError } from "@/lib/log-error";
import { listMembershipsByEntity } from "@/lib/membership-store";
import { v3InvitePrepayDenial } from "@/lib/v3-firm-limit";

/** Reine Entscheidung. */
export function invitesOpenFrom(facts: { denied: boolean; activeMembers: number }): boolean {
  return !facts.denied || facts.activeMembers > 0;
}

export async function invitesOpenForEntity(email: string, entityId: string): Promise<boolean> {
  try {
    const denied = (await v3InvitePrepayDenial(email)) !== null;
    let activeMembers = 0;
    if (denied && entityId.trim()) {
      activeMembers = (await listMembershipsByEntity(entityId)).filter((row) => row.status === "active").length;
    }
    return invitesOpenFrom({ denied, activeMembers });
  } catch (error) {
    logError("[fragebogen] Einladungs-Hinweis nicht geladen", error, { level: "warn" });
    return false;
  }
}
