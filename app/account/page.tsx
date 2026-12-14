import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountAboCard, aboBlockSichtbar } from "@/components/account-abo";
import { isPricingV2 } from "@/lib/pricing-model";
import { AccountPlanCard } from "@/components/account-plan";
import { loadAccountPlanView } from "@/lib/plan-view";
import { AccountCompanyCard, accountModuleHref } from "@/components/account-company-card";
import { AccountDashboard } from "@/components/account-dashboard";
import { dashboardVersionen } from "@/lib/account-versionen";
import { hatPdfVersionFuerZip } from "@/lib/kuendigung-zip";
import { buildDashboard, dashNext, lastActivityByActor, lastEditsFromAudit, latestEditedModule, type DashActivity } from "@/lib/account-dashboard";
import { listAuditForEntity } from "@/lib/audit-store";
import { lastLoginByActor } from "@/lib/login-verlauf";
import type { AuditEvent } from "@/lib/audit-log";
import { BETRIEBS_CHECK_STEP_ID } from "@/lib/intake-catalog";
import { isGesamt, ensureGesamt } from "@/lib/module/status";
import { answersFromSheetRow } from "@/lib/types";
import type { IntakeDraft } from "@/lib/intake-draft-shared";
import { LogoutButton } from "@/components/logout-button";
import { SchnellversionKonto } from "@/components/schnellversion-konto";
import { RefreshStoredView } from "@/components/refresh-stored-view";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { prepareAccountCheckout, readAccountCheckout } from "@/lib/account-checkout-prefill";
import { isPreviewSession } from "@/lib/preview-session";
import { PAID_INTAKE_LABEL, paidIntakePathForOwner } from "@/lib/account-paid-intake";
import { accountCompanyCards, draftsNotOnCompanyCard } from "@/lib/account-hub";
import { FIRMA_ADD_LABEL, accountExtraFirmEnabled } from "@/lib/account-labels";
import { getSessionEmail } from "@/lib/auth";
import { isCompAccessEmail } from "@/lib/comp-access";
import { hasDs24Access } from "@/lib/digistore24-access";
import {
  coveredIntakePath,
  emptyIncludedFirmCoverage,
  EXTRA_FIRM_NOTE,
  firmPosition,
  firmStartDecision,
  loadIncludedFirmCoverage,
} from "@/lib/subscription-coverage";
import { runWithSheetsMeasure } from "@/lib/sheets-meter";
import { isSheetsOutage, SHEETS_RETRY_MESSAGE } from "@/lib/sheets-unavailable";
import { firmaDatenPath, latestOwnedInFamily } from "@/lib/documents";
import { entityCapReached, MAX_ENTITIES_PER_ACCOUNT } from "@/lib/entities";
import { lifecycleNotice } from "@/lib/kuendigung";
import { MEMBER_PDF_HINT } from "@/lib/membership-copy";
import { memberAddressLine } from "@/lib/membership-draft";
import { loadMemberFirms } from "@/lib/membership-view";
import {
  buchungKarteZeigen,
  DAUERHAFT_KARTE,
  dauerhaftCheckoutHref,
  dauerhaftKarteEntity,
  mitwirkendeKarteItems,
  mitwirkendeSichtbar,
  type MitwirkendeKarteItem,
} from "@/lib/dauerhaft-karte";
import { listMemberships } from "@/lib/membership-store";
import { v3InvitePrepayDenial } from "@/lib/v3-firm-limit";
import { listLifecycleByEmail } from "@/lib/kuendigung-store";
import {
  accountDraftContinueHref,
  accountDraftModuleHref,
  hrefWithStep,
  moduleFirstOpenStepId,
  accountDraftProgressFromDraft,
} from "@/lib/account-progress";
import {
  listOpenDraftsForEmail,
  openDraftContinueEntityId,
  openDraftIsBereich,
  openDraftLabel,
  openDraftContinuePath,
} from "@/lib/open-drafts";
import { abschlussHref } from "@/lib/abschluss-schritt";
import { firstQueryValue } from "@/lib/query";
import { findLatestStripeCustomerIdByEmail, findUndocumentedPaidSessionId } from "@/lib/store";
import { portalStatusCopy, portalStatusFromQuery } from "@/lib/stripe";
import { schnellversionOffered } from "@/lib/schnellversion-flag";
import { listSvPurchases } from "@/lib/schnellversion-record";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Meine Firmen",
  robots: { index: false, follow: false },
};

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ portal?: string | string[]; kauf?: string | string[] }>;
}) {
  const email = await getSessionEmail();
  // Nur-Lese-Vorschau: /account darf beim Laden nichts schreiben.
  const previewReadOnly = await isPreviewSession();
  if (!email) {
    redirect("/login");
  }
  // Aktiver Digistore24-Zugang öffnet das Produkt wie Comp. Stripe-Daten (Kunde,
  // Abdeckung, Kündigung) werden aber nur für die Comp-Allowlist übersprungen.
  const compEmail = isCompAccessEmail(email);
  const ds24Access = !compEmail && (await hasDs24Access(email));
  const compAccess = compEmail || ds24Access;

  const params = await searchParams;
  const portalStatus = portalStatusFromQuery(firstQueryValue(params.portal));
  const portalCopy = portalStatus ? portalStatusCopy(portalStatus) : null;

  const loaded = await runWithSheetsMeasure("GET /account", async () => {
    const prepare = async () => {
      try {
        return previewReadOnly ? await readAccountCheckout(email) : await prepareAccountCheckout(email);
      } catch (error) {
        if (!isSheetsOutage(error)) throw error;
        await new Promise((resolve) => setTimeout(resolve, 800));
        return previewReadOnly ? readAccountCheckout(email) : prepareAccountCheckout(email);
      }
    };
    let entities: Awaited<ReturnType<typeof prepareAccountCheckout>>["entities"] = [];
    let docs: Awaited<ReturnType<typeof prepareAccountCheckout>>["documents"] = [];
    let profile: Awaited<ReturnType<typeof prepareAccountCheckout>>["profile"] = null;
    let groups: ReturnType<typeof accountCompanyCards>["groups"] = [];
    let openDrafts: ReturnType<typeof accountCompanyCards>["openDrafts"] = [];
    let looseDrafts: ReturnType<typeof accountCompanyCards>["openDrafts"] = [];
    let sheetsDown = false;
    let customerId = "";
    let loadFailed = false;
    let firmsReady = false;
    let lifecycleRows: Awaited<ReturnType<typeof listLifecycleByEmail>> = [];
    let openPaidSession = "";
    try {
      const prepared = await prepare();
      entities = prepared.entities;
      docs = prepared.documents;
      profile = prepared.profile;
      const hub = accountCompanyCards(entities, docs, await listOpenDraftsForEmail(email, { readOnly: previewReadOnly }));
      groups = hub.groups;
      openDrafts = hub.openDrafts;
      looseDrafts = draftsNotOnCompanyCard(hub);
      firmsReady = true;
    } catch (error) {
      loadFailed = true;
      firmsReady = false;
      console.error(
        "[account] Konto nicht geladen",
        error instanceof Error ? error.name : "error",
      );
      sheetsDown = isSheetsOutage(error);
    }
    if (!loadFailed && !compEmail) {
      try {
        customerId = (await findLatestStripeCustomerIdByEmail(email)) ?? "";
      } catch (error) {
        console.error(
          "[account] Stripe-Kunde nicht gelesen",
          error instanceof Error ? error.name : "error",
        );
      }
    }
    try {
      lifecycleRows = await listLifecycleByEmail(email);
    } catch (error) {
      console.error(
        "[account] Abo-Status konnte nicht gelesen werden",
        error instanceof Error ? error.name : "error",
      );
    }
    try {
      openPaidSession = await findUndocumentedPaidSessionId(email);
    } catch (error) {
      console.error(
        "[account] offene Zahlung nicht gelesen",
        error instanceof Error ? error.name : "error",
      );
    }
    return {
      entities,
      docs,
      profile,
      groups,
      openDrafts,
      looseDrafts,
      sheetsDown,
      customerId,
      loadFailed,
      firmsReady,
      lifecycleRows,
      openPaidSession,
    };
  });
  const {
    entities,
    docs,
    profile,
    groups,
    openDrafts,
    looseDrafts,
    sheetsDown,
    customerId,
    loadFailed,
    firmsReady,
    lifecycleRows,
    openPaidSession,
  } = loaded;
  const notice = lifecycleNotice(lifecycleRows);
  const svRows = schnellversionOffered() ? await listSvPurchases(email) : [];
  const planView = compAccess ? null : await loadAccountPlanView(email, docs, entities.length === 1 ? entities[0]?.name : "");
  const purchaseNotice = firstQueryValue(params.kauf);
  if (planView?.deactivated) {
    // Neues Modell (28.10.): Option 1 nach Tag 30 – kein Dashboard, nur „Konto deaktiviert“ mit Reaktivierung.
    return (
      <>
        <SiteHeader backHref="/" backLabel="← Zur Startseite" />
        <main className="wrap account-wrap page">
          <AccountPlanCard view={planView} purchase={purchaseNotice} />
          <SchnellversionKonto rows={svRows} />
        </main>
        <SiteFooter />
      </>
    );
  }
  const memberFirms = await loadMemberFirms(email);
  // Buchungskarte „Dauerhaft“: nur mit Flag an der Firma, nur für die Inhaber:in, nie nach Kauf.
  const karteEntity = dauerhaftKarteEntity({
    sessionEmail: email,
    entities,
    compAccess,
    alreadyPurchased: Boolean(planView) || Boolean(openPaidSession),
  });
  // Mitwirkende je eigener Firma (gleiche Liste wie unter /account/firma/<id>). Nur lesen.
  let membersByEntity: Map<string, MitwirkendeKarteItem[]> | null = new Map();
  const ownEntities = entities.filter((entity) => mitwirkendeSichtbar(entity, email));
  if (ownEntities.length > 0) {
    try {
      const rows = await listMemberships();
      const map = new Map<string, MitwirkendeKarteItem[]>();
      for (const entity of ownEntities) {
        map.set(entity.entityId, mitwirkendeKarteItems(rows.filter((row) => row.entityId === entity.entityId)));
      }
      membersByEntity = map;
    } catch (error) {
      membersByEntity = null;
      console.error(
        "[account] Mitwirkende nicht geladen",
        error instanceof Error ? error.name : "error",
      );
    }
  }
  const writesOpen = notice.writesOpen;
  const downloadsOpen = notice.downloadsOpen;
  const draftCoversPurchase = openDrafts.some(
    (draft) => draft.stripeSessionId.trim() && draft.stripeSessionId.trim() === openPaidSession,
  );
  const paidIntakeHref =
    writesOpen && openPaidSession && !draftCoversPurchase
      ? paidIntakePathForOwner({
          sessionEmail: email,
          ownerEmail: email,
          sessionId: openPaidSession,
        })
      : "";
  let paidIntakePlaced = false;
  const stripeBound =
    Boolean(customerId) ||
    docs.some((row) => row.stripeCustomerId || row.stripeSessionId) ||
    lifecycleRows.some((row) => row.stripeCustomerId);
  const showAbo = !(memberFirms.length > 0 && entities.length === 0 && !stripeBound);
  const coverage = compEmail
    ? emptyIncludedFirmCoverage()
    : await loadIncludedFirmCoverage(email);
  // v2 mit PRICING_EXTRA_FIRMS_ENABLED: kein Limit von 5 Firmen (R1 neu).
  const atCap = !coverage.planFirms && entityCapReached(entities.length);
  const coveredEntityIds = new Set(
    entities
      .filter((entity) => {
        if (compAccess) return true;
        return (
          firmStartDecision({
            sessionEmail: email,
            entityOwnerEmail: entity.userEmail,
            entityId: entity.entityId,
            firmPosition: firmPosition(entities, entity.entityId),
            coverage,
          }) === "intake"
        );
      })
      .map((entity) => entity.entityId),
  );
  const looseDraftCovered = (draft: (typeof looseDrafts)[number]) =>
    coveredEntityIds.has(openDraftContinueEntityId(draft));

  // Konto-Übersicht (Design A) je eigener Firma mit Gesamt-Entwurf oder Gesamtdokument.
  // Zahlen aus den gespeicherten Angaben; nichts wird geschrieben.
  const dashSources = groups.flatMap((group) => {
    const entity = group.entity;
    if (!entity || !mitwirkendeSichtbar(entity, email)) return [];
    const covered = coveredEntityIds.has(entity.entityId);
    const draft = group.continueDrafts.find((item) => !openDraftIsBereich(item));
    if (draft) {
      const raw = draft.answers && typeof draft.answers === "object" ? draft.answers : null;
      if (!raw) return [];
      const progress = accountDraftProgressFromDraft(draft, entity);
      return [
        {
          entity,
          families: group.families,
          drafts: group.continueDrafts.filter((item) => !openDraftIsBereich(item)),
          answers: isGesamt(raw) ? raw : ensureGesamt(raw),
          hrefFor: (modulId: string) => accountDraftModuleHref(draft, modulId, { covered }, entity),
          draft,
          covered,
          betriebsCheckOffen: progress.stepId === BETRIEBS_CHECK_STEP_ID,
          betriebsCheckHref: accountDraftContinueHref(draft, { covered }),
          hasDocument: false,
          hasUnpaidDraft: group.continueDrafts.some((item) => !item.stripeSessionId.trim()),
        },
      ];
    }
    for (const family of group.families) {
      const row = latestOwnedInFamily(family.versions, email) ?? family.latest;
      if (!row?.documentId) continue;
      const answers = answersFromSheetRow(row);
      if (!isGesamt(answers)) continue;
      return [
        {
          entity,
          families: group.families,
          drafts: group.continueDrafts.filter((item) => !openDraftIsBereich(item)),
          answers,
          hrefFor: (modulId: string) => accountModuleHref(row.documentId, modulId, answers, entity),
          draft: null as IntakeDraft | null,
          covered: false,
          betriebsCheckOffen: false,
          betriebsCheckHref: "",
          hasDocument: true,
          hasUnpaidDraft: false,
        },
      ];
    }
    return [];
  });
  // Einladen vor der Buchung (neues Preismodell): die Übersicht erklärt es und zeigt den Weg zur Buchung.
  const inviteBlockedMessage =
    dashSources.length > 0 && !compAccess ? await v3InvitePrepayDenial(email).catch(() => null) : null;
  const dashboards = await Promise.all(
    dashSources.map(async (source) => {
      const entityId = source.entity.entityId;
      let events: AuditEvent[] = [];
      try {
        events = await listAuditForEntity(entityId);
      } catch (error) {
        console.error(
          "[account] Änderungsprotokoll nicht geladen",
          error instanceof Error ? error.name : "error",
        );
      }
      const lastEdits = lastEditsFromAudit(events);
      const board = buildDashboard(source.answers, { hrefFor: source.hrefFor, lastEdits, firm: source.entity });
      const latest = latestEditedModule(board, lastEdits);
      const firstOpenHref = (modulId: string) =>
        hrefWithStep(source.hrefFor(modulId), moduleFirstOpenStepId(source.answers, modulId));
      const next = dashNext(board, {
        betriebsCheckOffen: source.betriebsCheckOffen,
        betriebsCheckHref: source.betriebsCheckHref,
        latest,
        firstOpenHref,
      });
      const start = compAccess
        ? "intake"
        : firmStartDecision({
            sessionEmail: email,
            entityOwnerEmail: source.entity.userEmail,
            entityId,
            firmPosition: firmPosition(entities, entityId),
            coverage,
          });
      const showBooking = buchungKarteZeigen({
        owner: mitwirkendeSichtbar(source.entity, email),
        writesOpen,
        compAccess,
        alreadyPurchased: Boolean(planView) || Boolean(openPaidSession),
        flagged: karteEntity?.entityId === entityId,
        pricingV2: isPricingV2(),
        stripeBound,
        covered: coveredEntityIds.has(entityId),
        denied: start === "denied",
        hasDocument: source.hasDocument,
        hasUnpaidDraft: source.hasUnpaidDraft,
      });
      const activity: Map<string, DashActivity> = lastActivityByActor(events);
      // Neutrale Paketkarte: ohne paket=…, Vorauswahl bleibt „Einmalig“.
      const bookingHref = dauerhaftCheckoutHref(entityId, openDrafts, { vorauswahl: "keine" });
      // Weg zur Buchung beim gesperrten Einladen („Jetzt kompletten Zugang buchen“): wie bisher mit paket=mitglied.
      const inviteBookingHref = dauerhaftCheckoutHref(entityId, openDrafts);
      return {
        entityId,
        firmName: source.entity.name,
        board,
        next,
        bookingHref: showBooking ? bookingHref : "",
        versionen: dashboardVersionen(source.families, source.drafts, downloadsOpen),
        relevanzDraftKey: source.draft?.draftKey ?? "",
        // Owner-Dashboard einer Gesamt-Firma: zum Abschluss-Schritt (bestehende Absende-Logik).
        absendenHref: abschlussHref(
          source.draft
            ? openDraftContinuePath(source.draft, { covered: source.covered })
            : source.hrefFor("m01"),
        ),
        mitwirkende: {
          ownerEmail: email,
          ownerName: profile?.name ?? "",
          members: membersByEntity === null ? null : (membersByEntity.get(entityId) ?? []),
          activity,
          lastLogin: lastLoginByActor(events),
          inviteHref: writesOpen ? `${firmaDatenPath(entityId)}#mitwirkende-heading` : "",
          inviteBlocked: inviteBlockedMessage
            ? { bookingHref: writesOpen && start !== "denied" ? inviteBookingHref : "" }
            : null,
        },
      };
    }),
  );

  return (
    <>
      <SiteHeader backHref="/" backLabel="← Zur Startseite" />
      <main className="wrap account-wrap page">
        <p className="kicker">Konto</p>
        <h1>Meine Firmen</h1>
        {svRows.length > 0 ? <SchnellversionKonto rows={svRows} /> : null}
        <p className="lead">
          {profile?.name ? (
            <>
              {profile.name}
              <br />
              <span className="doc-meta">{email}</span>
            </>
          ) : (
            email
          )}
        </p>

        {portalCopy && (
          <p
            className={portalCopy.tone === "ok" ? "banner ok" : "banner warn"}
            role="status"
          >
            {portalCopy.text}
          </p>
        )}

        {dashboards.map((dash) => (
          <AccountDashboard
            key={dash.entityId}
            entityId={dash.entityId}
            firmName={dash.firmName}
            board={dash.board}
            next={dash.next}
            writesOpen={writesOpen}
            mitwirkende={dash.mitwirkende}
            bookingHref={dash.bookingHref}
            versionen={dash.versionen}
            relevanzDraftKey={dash.relevanzDraftKey}
            previewReadOnly={previewReadOnly}
            absendenHref={dash.absendenHref}
          />
        ))}

        {looseDrafts.length > 0 && (
          <section className="card" id="offene-entwuerfe" aria-labelledby="offene-entwuerfe-heading">
            <h2 id="offene-entwuerfe-heading">Offener Entwurf</h2>
            <p className="prose">
              Ihre Angaben sind gespeichert. Sie können den Entwurf weiter ausfüllen.
            </p>
            {looseDrafts.map((draft) => {
              const progress = accountDraftProgressFromDraft(draft);
              return (
                <div className="draft-progress" key={draft.draftKey}>
                  <p className="doc-meta">{openDraftLabel(draft)}</p>
                  <p className="draft-progress-summary">{progress.summary}</p>
                  {progress.openPointsText ? <p className="doc-meta">{progress.openPointsText}</p> : null}
                  {writesOpen ? (
                    <div className="actions">
                      <a className="btn" href={accountDraftContinueHref(draft, { covered: looseDraftCovered(draft) })}>
                        Weiter ausfüllen
                      </a>
                    </div>
                  ) : (
                    <span className="hint">Neue Versionen sind nach dem Vertragsende nicht mehr möglich.</span>
                  )}
                </div>
              );
            })}
          </section>
        )}

        {memberFirms.length > 0 ? (
          <section aria-labelledby="mitwirkung-konto-heading">
            <h2 id="mitwirkung-konto-heading">Mitwirkung</h2>
            <p className="prose">
              Angemeldet als {email}. {MEMBER_PDF_HINT}
            </p>
            <div className="entity-list">
              {memberFirms.map((firm) => (
                <article className="card" key={firm.entityId}>
                  <h3>Mitwirkung · {firm.name}</h3>
                  <p>{memberAddressLine(firm)}</p>
                  <p className="doc-meta">Eingeladen von {firm.invitedBy}</p>
                  <div className="actions">
                    <Link className="btn" href={`/account/mitwirkung/${firm.entityId}`}>
                      Module öffnen
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ) : null}

        {memberFirms.length > 0 ? <h2>Ihre Firmen</h2> : null}
        <div className="account-companies" id="firmen">
          {!firmsReady || loadFailed ? (
            <div className="card">
              <p className="prose">
                {sheetsDown
                  ? SHEETS_RETRY_MESSAGE
                  : "Ihre Firmen konnten gerade nicht geladen werden. Bitte laden Sie die Seite neu."}
              </p>
            </div>
          ) : entities.length === 0 && docs.length === 0 ? (
            <div className="card">
              <p className="prose">
                Zu dieser E-Mail liegt noch keine Firma vor.
              </p>
              {writesOpen && (
                <div className="actions entity-actions">
                  {paidIntakeHref ? (
                    <Link className="btn" href={paidIntakeHref}>
                      {PAID_INTAKE_LABEL}
                    </Link>
                  ) : null}
                  <Link
                    className={
                      paidIntakeHref || (!stripeBound && !compAccess) ? "btn ghost" : "btn"
                    }
                    href="/account/firma/neu"
                  >
                    Firma anlegen
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="entity-list">
                {groups.map((group) => {
                  const emptyCard =
                    group.families.length === 0 && group.continueDrafts.length === 0;
                  const entityId = group.entity?.entityId ?? "";
                  const position = entityId ? firmPosition(entities, entityId) : 0;
                  const start =
                    !compAccess && group.entity
                      ? firmStartDecision({
                          sessionEmail: email,
                          entityOwnerEmail: group.entity.userEmail,
                          entityId,
                          firmPosition: position,
                          coverage,
                        })
                      : "checkout";
                  const coveredIntakeHref = start === "intake" ? coveredIntakePath(entityId) : "";
                  const offerPaidIntake =
                    Boolean(paidIntakeHref) && emptyCard && !paidIntakePlaced && !coveredIntakeHref;
                  if (offerPaidIntake) paidIntakePlaced = true;
                  return (
                    <AccountCompanyCard
                      key={group.entity?.entityId ?? "unbound"}
                      group={group}
                      email={email}
                      empty={emptyCard}
                      writesOpen={writesOpen}
                      downloadsOpen={downloadsOpen}
                      paidIntakeHref={offerPaidIntake ? paidIntakeHref : ""}
                      compAccess={compAccess}
                      coveredIntakeHref={coveredIntakeHref}
                      extraFirmNote={
                        !compAccess && !coverage.planFirms && position > MAX_ENTITIES_PER_ACCOUNT
                      }
                    />
                  );
                })}
              </div>
              <div className="entity-toolbar">
                {writesOpen ? (
                  <>
                    {paidIntakeHref && !paidIntakePlaced ? (
                      <Link className="btn" href={paidIntakeHref}>
                        {PAID_INTAKE_LABEL}
                      </Link>
                    ) : null}
                    {entities.length === 0 ? (
                      <Link className="btn ghost" href="/account/firma/neu">
                        Firma anlegen
                      </Link>
                    ) : accountExtraFirmEnabled() ? (
                      <Link className="btn ghost" href="/account/firma/neu">
                        {FIRMA_ADD_LABEL}
                      </Link>
                    ) : null}
                    {atCap && (entities.length === 0 || accountExtraFirmEnabled()) ? (
                      <p className="hint">{EXTRA_FIRM_NOTE}</p>
                    ) : null}
                  </>
                ) : null}
              </div>
            </>
          )}
        </div>

        <div className="account-tiles">
          {planView ? <AccountPlanCard view={planView} purchase={purchaseNotice} /> : null}
          {aboBlockSichtbar({ showAbo, planView: Boolean(planView), compAccess, ds24Access, stripeBound }) ? (
            <AccountAboCard
              stripeBound={stripeBound}
              notice={notice}
              compAccess={compAccess}
              ds24Access={ds24Access}
              hatVersion={hatPdfVersionFuerZip(email, docs)}
            />
          ) : null}
        </div>

        <p className="hint account-note">
          {stripeBound
            ? "Ihre Anmeldung läuft über die E-Mail-Adresse aus Ihrer Bestellung."
            : "Ihre Anmeldung läuft über die E-Mail-Adresse aus Ihrem Fragebogen."}{" "}
          Der Name im Profil ändert die Anmeldung nicht. {EXTRA_FIRM_NOTE}
        </p>

        <LogoutButton className="account-logout" />
        <RefreshStoredView />
      </main>
      <SiteFooter />
    </>
  );
}
