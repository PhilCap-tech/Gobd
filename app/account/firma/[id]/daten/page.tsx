import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { AccountAdminName } from "@/components/account-admin-name";
import { customerHubTitle } from "@/lib/account-display";
import { getSessionEmail, loginPath } from "@/lib/auth";
import { findActiveMembership, listMembershipsByEntity } from "@/lib/membership-store";
import { getAccountProfile, getOwnedEntity } from "@/lib/store";
import { SHEETS_RETRY_MESSAGE } from "@/lib/sheets-unavailable";
import { DAUERHAFT_KARTE, MITWIRKENDE_KARTE, dauerhaftCheckoutHref, mitwirkendeKarteItems } from "@/lib/dauerhaft-karte";
import { listAuditForEntity } from "@/lib/audit-store";
import { lastLoginByActor, lastLoginText } from "@/lib/login-verlauf";
import { MODULE } from "@/lib/module/katalog";
import { moduleIdList } from "@/lib/memberships";
import { v3InvitePrepayDenial } from "@/lib/v3-firm-limit";
import { isPreviewSession } from "@/lib/preview-session";
import { listOpenDraftsForEmail } from "@/lib/open-drafts";
import { MitwirkendePanel, type MitwirkendeListItem } from "../../mitwirkende-panel";
import { FirmaForm } from "../../firma-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Firmendaten",
  robots: { index: false, follow: false },
};

/**
 * Firmenseite (Philip 13.12. 12:42): Firmendaten bearbeiten, Administrator, Mitwirkende.
 * Mitwirkende (Philip 13.12. 14:22): Personen einladen und Module zuweisen nur hier, mit dem
 * bestehenden MitwirkendePanel und /api/auth/invite der bisherigen Mitwirkenden-Seite.
 */
export default async function FirmaDatenPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const email = await getSessionEmail();
  if (!email) redirect(loginPath(`/account/firma/${id}/daten`));

  let entity: Awaited<ReturnType<typeof getOwnedEntity>> = null;
  let unavailable = false;
  try {
    entity = await getOwnedEntity(id, email);
  } catch (error) {
    unavailable = true;
    console.error("[account] Firma nicht geladen", error instanceof Error ? error.name : "error");
  }
  if (!entity && !unavailable) {
    try {
      if (await findActiveMembership(email, id)) redirect(`/account/mitwirkung/${id}`);
    } catch (error) {
      unavailable = true;
      console.error("[account] Mitwirkung nicht geprüft", error instanceof Error ? error.name : "error");
    }
  }

  let adminName = "";
  let members: ReturnType<typeof mitwirkendeKarteItems> | null = [];
  let panelMembers: MitwirkendeListItem[] = [];
  let lastLogin: Map<string, string> | null = null;
  if (entity) {
    try {
      adminName = (await getAccountProfile(email))?.name ?? "";
    } catch (error) {
      console.error("[account] Profil nicht geladen", error instanceof Error ? error.name : "error");
    }
    try {
      // Anmelde-Verlauf aus #436: letzte Anmeldung je Person aus dem Änderungsprotokoll.
      lastLogin = lastLoginByActor(await listAuditForEntity(entity.entityId));
    } catch (error) {
      console.error("[account] Anmelde-Verlauf nicht geladen", error instanceof Error ? error.name : "error");
    }
    try {
      const rows = await listMembershipsByEntity(entity.entityId);
      members = mitwirkendeKarteItems(rows);
      panelMembers = rows
        .filter((row) => row.status === "pending" || row.status === "active")
        .map((row) => ({
          membershipId: row.membershipId,
          memberEmail: row.memberEmail,
          status: row.status === "active" ? "active" : "pending",
          moduleIds: moduleIdList(row.moduleIds),
        }));
    } catch (error) {
      members = null;
      console.error("[account] Mitwirkende nicht geladen", error instanceof Error ? error.name : "error");
    }
  }

  // Gleiche Sperre wie auf der bisherigen Mitwirkenden-Seite: vor der Buchung erklärt, mit Weg zur Buchung.
  const inviteBlocked = entity ? await v3InvitePrepayDenial(email) : null;
  let bookingHref = "";
  if (entity && inviteBlocked) {
    let drafts: Awaited<ReturnType<typeof listOpenDraftsForEmail>> = [];
    try {
      drafts = await listOpenDraftsForEmail(email, { readOnly: await isPreviewSession() });
    } catch (error) {
      console.error("[account] Entwürfe nicht geladen", error instanceof Error ? error.name : "error");
    }
    bookingHref = dauerhaftCheckoutHref(entity.entityId, drafts);
  }

  return (
    <>
      <SiteHeader backHref="/account" backLabel="← Zum Konto" />
      <main className="wrap page">
        <p className="kicker">Konto</p>
        {unavailable || !entity ? (
          <div className="card">
            <h1>Firma nicht verfügbar</h1>
            <p className="prose">{unavailable ? SHEETS_RETRY_MESSAGE : "Diese Firma gehört nicht zu Ihrem Konto."}</p>
            <div className="actions" style={{ marginTop: 16 }}>
              <Link className="btn" href="/account">
                Zum Konto
              </Link>
            </div>
          </div>
        ) : (
          <>
            <h1>Firmendaten</h1>
            <p className="lead">{customerHubTitle(entity.name, "Firma")}</p>

            <section aria-labelledby="firmendaten-heading" data-firmendaten>
              <h2 id="firmendaten-heading">Firmendaten bearbeiten</h2>
              <FirmaForm
                previewReadOnly={await isPreviewSession()}
                mode="edit"
                entityId={entity.entityId}
                showCheckoutNote={entity.checkoutPrefill === "review"}
                initial={{
                  name: entity.name,
                  street: entity.street,
                  zip: entity.zip,
                  city: entity.city,
                  stnr: entity.stnr,
                  ustId: entity.ustId,
                }}
              />
            </section>

            <section className="card" style={{ marginTop: 24 }} aria-labelledby="administrator-heading" data-administrator>
              <h2 id="administrator-heading">Administrator</h2>
              <p className="doc-meta">
                {adminName ? `${adminName} · ` : ""}
                {email}
              </p>
              {lastLogin ? (
                <p className="doc-meta" data-last-login>
                  {lastLoginText(lastLogin.get(email.trim().toLowerCase()))}
                </p>
              ) : null}
              <AccountAdminName initialName={adminName} previewReadOnly={await isPreviewSession()} />
            </section>

            <section className="card" style={{ marginTop: 24 }} aria-labelledby="mitwirkende-heading" data-firma-mitwirkende>
              <h2 id="mitwirkende-heading">{MITWIRKENDE_KARTE.title}</h2>
              <p className="hint" data-mitwirkende-admin-hinweis>
                {MITWIRKENDE_KARTE.adminHinweis}
              </p>
              {/*
                Mitwirkende sind eingeladene Personen (Einträge in der Mitgliedschaft). Die Inhaber:in bzw.
                der Administrator steht darüber in der eigenen Karte und ist keine Mitwirkende.
                Ohne Mitwirkende zeigt die Liste nichts; „Noch keine aktive Person.“ steht einmal im Bereich darunter.
              */}
              {members === null || members.length === 0 ? null : (
                <ul className="firma-mitwirkende-liste">
                  {members.map((item) => (
                    <li key={item.membershipId} data-member-status={item.status}>
                      {item.memberEmail}{" "}
                      <span className={item.status === "active" ? "dash-badge angaben" : "dash-badge offen"}>
                        {item.status === "active" ? MITWIRKENDE_KARTE.statusActive : MITWIRKENDE_KARTE.statusInvited}
                      </span>
                      {lastLogin ? (
                        <span className="doc-meta" data-last-login>
                          {" · "}
                          {lastLoginText(lastLogin.get(item.memberEmail.trim().toLowerCase()))}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <div data-firma-mitwirkende-verwalten>
              <MitwirkendePanel
                previewReadOnly={await isPreviewSession()}
                entityId={entity.entityId}
                firmName={entity.name}
                members={panelMembers}
                unavailable={members === null}
                ohneUeberschrift
                inviteBlocked={inviteBlocked}
                bookingHref={bookingHref}
                bookingLabel={DAUERHAFT_KARTE.button}
                modules={MODULE.map((modul) => ({ id: modul.id, nr: modul.nr, titel: modul.titel }))}
              />
            </div>
          </>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
