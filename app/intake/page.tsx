import { ABSCHLUSS_SCHRITT } from "@/lib/abschluss-schritt";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PendingSubmitButton } from "@/components/pending-submit-button";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getCheckoutGrant, getSessionEmail, loginPath } from "@/lib/auth";
import { isCompAccessEmail } from "@/lib/comp-access";
import { hasDs24Access } from "@/lib/digistore24-access";
import {
  firmPosition,
  firmStartDecision,
  loadIncludedFirmCoverage,
} from "@/lib/subscription-coverage";
import { notifyBuyerOfCheckout } from "@/lib/buyer-onboarding";
import {
  CHECKOUT_BACK_TO_ACCOUNT,
  checkoutAlreadyGranted,
  checkoutHandoffButtonCopy,
  checkoutOwnerMismatchCopy,
  intakeCheckoutGate,
  intakeEntryDecision,
  ownerEmailAfterVerifiedCheckout,
} from "@/lib/checkout-session";
import { checkoutSessionGrant } from "@/lib/checkout-session-grant";
import { LOGIN_LINK_FAILED_NOTICE } from "@/lib/login-mail";
import { groupDocumentFamilies, nextVersionNumber } from "@/lib/documents";
import { authorizeDeliveredWrite, LOGIN_TO_CHANGE_COPY } from "@/lib/session-write";
import { entityById, entityChoices, type Entity } from "@/lib/entities";
import type { FirmFacts } from "@/lib/intake-catalog";
import { devCheckoutStubAllowed, isStubCheckoutSessionId } from "@/lib/checkout-stub";
import {
  loadOwnerSessionDraft,
  openDraftCompany,
  openDraftIsBereich,
} from "@/lib/open-drafts";
import { isStripeConfigured, isStripeTestMode } from "@/lib/env";
import { isSheetsOutage, SHEETS_RETRY_MESSAGE } from "@/lib/sheets-unavailable";
import { answersForNewBereich } from "@/lib/intake-catalog";
import { BELEGFLUSS, bereichIdOf, isBereichId } from "@/lib/bereiche";
import { firstQueryValue } from "@/lib/query";
import {
  findDocumentById,
  findLatestDocumentByStripeSessionId,
  findLatestPaidCheckoutByEmail,
  getOwnedEntity,
  listDocumentFamily,
  listDocumentsByEmail,
  listEntitiesByEmail,
} from "@/lib/store";
import {
  resolveCheckoutSession,
  type CheckoutResolveError,
} from "@/lib/stripe";
import {
  answersFromSheetRow,
  emailsEqual,
  emptyAnswers,
  identityFromSheetRow,
  type IntakeAnswers,
} from "@/lib/types";
import { answersForGesamt } from "@/lib/module/migration";
import { countsInReporting } from "@/lib/test-entities";
import { purchaseSessionIdFromCheckout } from "@/lib/tracking";
import { IntakeForm } from "./intake-form";
import { isPreviewSession } from "@/lib/preview-session";
import { PurchaseThanks } from "./purchase-thanks";
import { GuestDraftAdopt } from "@/components/guest-draft-adopt";
import { type GuestAdoptFacts } from "@/lib/guest-start";
import { loadIntakeDraft } from "@/lib/intake-draft";
import { draftIsEmpty, draftRevision, normalizeDraftKey } from "@/lib/intake-draft-shared";
import { intakeGuestStartEnabled } from "@/lib/pricing-model";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Fragebogen",
  robots: { index: false, follow: false },
};

const GATE_COPY: Record<
  CheckoutResolveError,
  { title: string; body: string }
> = {
  missing: {
    title: "Zuerst Dokumentation starten",
    body: "Der Fragebogen folgt nach der Bestellung. Ohne abgeschlossene Zahlung geht es hier nicht weiter.",
  },
  not_paid: {
    title: "Zahlung noch nicht bestätigt",
    body: "Die Zahlung ist noch nicht als abgeschlossen markiert. Wenn Sie gerade bezahlt haben, warten Sie kurz und prüfen Sie erneut.",
  },
  lookup_failed: {
    title: "Session konnte nicht geladen werden",
    body: "Die Zahlung konnte gerade nicht geprüft werden. Das ist oft vorübergehend. Bitte erneut versuchen.",
  },
  invalid: {
    title: "Checkout-Session ungültig",
    body: "Die Zahlungssitzung ist unbekannt oder abgelaufen. Bitte starten Sie den Checkout erneut.",
  },
};

function IntakeGate({
  error,
  sessionId,
}: {
  error: CheckoutResolveError;
  sessionId?: string;
}) {
  const copy = GATE_COPY[error];
  const retryHref =
    sessionId && error !== "missing"
      ? `/intake?session_id=${encodeURIComponent(sessionId)}`
      : null;

  return (
    <div className="card">
      <h1>{copy.title}</h1>
      <p className="prose">{copy.body}</p>
      <div className="actions" style={{ marginTop: 16 }}>
        {retryHref && (
          <a className="btn" href={retryHref}>
            Erneut versuchen
          </a>
        )}
        <Link className={retryHref ? "btn ghost" : "btn"} href="/checkout">
          Dokumentation starten
        </Link>
      </div>
    </div>
  );
}

function firmFromCheckout(session: {
  company: string;
  billingAddress?: { line1?: string; postalCode?: string; city?: string };
}): FirmFacts {
  return {
    name: session.company,
    billingLine1: session.billingAddress?.line1,
    billingPostalCode: session.billingAddress?.postalCode,
    billingCity: session.billingAddress?.city,
  };
}

function firmFromEntity(entity: Entity | null | undefined, fallbackName: string): FirmFacts {
  if (!entity) return { name: fallbackName };
  return {
    name: entity.name || fallbackName,
    street: entity.street,
    zip: entity.zip,
    city: entity.city,
    stnr: entity.stnr,
    ustId: entity.ustId,
  };
}

function EditGate({ loggedIn }: { loggedIn: boolean }) {
  return (
    <div className="card">
      <h1>Angaben nicht verfügbar</h1>
      <p className="prose">
        {loggedIn
          ? "Dieses Dokument gehört nicht zu Ihrem Konto."
          : "Dieses Dokument wurde nicht gefunden."}
      </p>
      <div className="actions" style={{ marginTop: 16 }}>
        <Link className="btn" href={loggedIn ? "/account" : loginPath("/intake")}>
          {loggedIn ? "Zum Konto" : "Anmelden"}
        </Link>
      </div>
    </div>
  );
}

function intakeReturnPath(params: {
  session_id?: string | string[];
  document_id?: string | string[];
  entity_id?: string | string[];
  bereich?: string | string[];
  basis?: string | string[];
  modus?: string | string[];
  schritt?: string | string[];
  modul?: string | string[];
}): string {
  const query = new URLSearchParams();
  for (const key of [
    "session_id",
    "document_id",
    "entity_id",
    "bereich",
    "basis",
    "modus",
    "schritt",
    "modul",
  ] as const) {
    const value = firstQueryValue(params[key]);
    if (value) query.set(key, value);
  }
  const text = query.toString();
  return text ? `/intake?${text}` : "/intake";
}

function CheckoutOwnerClash({
  signedInEmail,
  ownerEmail,
  sessionId,
  entityId = "",
  failed,
}: {
  signedInEmail: string;
  ownerEmail: string;
  sessionId: string;
  entityId?: string;
  failed: boolean;
}) {
  return (
    <div className="card">
      <h1>Anmeldung</h1>
      <p className="prose">{checkoutOwnerMismatchCopy(signedInEmail, ownerEmail)}</p>
      {failed ? <p className="error">{LOGIN_LINK_FAILED_NOTICE}</p> : null}
      <div className="actions" style={{ marginTop: 16 }}>
        <form method="post" action="/api/auth/checkout-handoff">
          <input type="hidden" name="session_id" value={sessionId} />
          {entityId ? <input type="hidden" name="entity_id" value={entityId} /> : null}
          <PendingSubmitButton>{checkoutHandoffButtonCopy(ownerEmail)}</PendingSubmitButton>
        </form>
        <Link className="btn ghost" href="/account">
          {CHECKOUT_BACK_TO_ACCOUNT}
        </Link>
      </div>
    </div>
  );
}

function LoginToChange({ nextPath }: { nextPath: string }) {
  return (
    <div className="card">
      <h1>Angaben ändern</h1>
      <p className="prose">{LOGIN_TO_CHANGE_COPY}</p>
      <div className="actions" style={{ marginTop: 16 }}>
        <Link className="btn" href={loginPath(nextPath)}>
          Anmelden
        </Link>
      </div>
    </div>
  );
}

function SheetsPause() {
  return (
    <>
      <SiteHeader backHref="/" backLabel="← Zur Startseite" />
      <main className="wrap page">
        <div className="card">
          <h1>Bitte einen Moment</h1>
          <p className="prose">{SHEETS_RETRY_MESSAGE}</p>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

async function IntakePage({
  searchParams,
}: {
  searchParams: Promise<{
    session_id?: string | string[];
    email?: string | string[];
    company?: string | string[];
    document_id?: string | string[];
    entity_id?: string | string[];
    bereich?: string | string[];
    basis?: string | string[];
    modus?: string | string[];
    schritt?: string | string[];
    modul?: string | string[];
    grant?: string | string[];
    handoff?: string | string[];
    fragebogen?: string | string[];
  }>;
}) {
  const params = await searchParams;
  const sessionIdQuery = firstQueryValue(params.session_id);
  const grantFlag = firstQueryValue(params.grant) ?? "";
  const checkoutGrant = await getCheckoutGrant();
  const sessionEmail = await getSessionEmail();
  const returnPath = intakeReturnPath(params);
  const handoffFailed = firstQueryValue(params.handoff) === "failed";

  let resumeDraft: Awaited<ReturnType<typeof loadOwnerSessionDraft>> = null;
  if (sessionIdQuery && !isStubCheckoutSessionId(sessionIdQuery)) {
    // Fresh Stripe return: one grant-blob read, then redirect. Document and
    // draft scans stay on the grant route so this response is not the 50s wait.
    const recordedGrant = await checkoutSessionGrant(sessionIdQuery);
    const fastEntry = intakeEntryDecision({
      sessionEmail,
      ownerEmail: recordedGrant?.email ?? "",
      alreadyUsed: Boolean(recordedGrant),
      checkoutCookieMatches: checkoutGrant?.sessionId === sessionIdQuery,
      grantFlag,
      hasSessionQuery: true,
    });
    if (fastEntry === "grant") {
      const q = new URLSearchParams();
      for (const key of [
        "session_id",
        "email",
        "company",
        "document_id",
        "entity_id",
        "bereich",
        "basis",
        "modus",
        "schritt",
        "modul",
      ] as const) {
        const value = firstQueryValue(params[key]);
        if (value) q.set(key, value);
      }
      redirect(`/api/checkout/grant?${q.toString()}`);
    }
    const prior = recordedGrant
      ? { granted: true, ownerEmail: recordedGrant.email }
      : await checkoutAlreadyGranted(sessionIdQuery);
    let ownerEmail = prior.ownerEmail;
    if (!ownerEmail && sessionEmail) {
      try {
        const resolved = await resolveCheckoutSession(sessionIdQuery);
        if (!("error" in resolved) && !resolved.stub) {
          const owner = await ownerEmailAfterVerifiedCheckout(
            {
              stub: resolved.stub,
              customerEmail: resolved.email,
              stripeSessionId: resolved.stripeSessionId,
            },
            async (id) => {
              const row = await findLatestDocumentByStripeSessionId(id);
              return row ? row.email : null;
            },
          );
          ownerEmail = owner || resolved.email.trim().toLowerCase();
        }
      } catch (error) {
        console.error(
          "[checkout] Kaufadresse nicht lesbar",
          error instanceof Error ? error.name : "error",
        );
      }
    }
    const entry = intakeEntryDecision({
      sessionEmail,
      ownerEmail,
      alreadyUsed: prior.granted,
      checkoutCookieMatches: checkoutGrant?.sessionId === sessionIdQuery,
      grantFlag,
      hasSessionQuery: true,
    });
    if (entry === "mismatch" && sessionEmail && ownerEmail) {
      try {
        await notifyBuyerOfCheckout({
          email: ownerEmail,
          sessionId: sessionIdQuery,
          entityId: firstQueryValue(params.entity_id) ?? "",
        });
      } catch (error) {
        console.error(
          "[checkout] Bestellmail nicht ausgelöst",
          error instanceof Error ? error.name : "error",
        );
      }
      return (
        <>
          <SiteHeader backHref="/account" backLabel="← Zum Konto" />
          <main className="wrap page">
            <CheckoutOwnerClash
              signedInEmail={sessionEmail}
              ownerEmail={ownerEmail}
              sessionId={sessionIdQuery}
              entityId={firstQueryValue(params.entity_id) ?? ""}
              failed={handoffFailed}
            />
          </main>
          <SiteFooter />
        </>
      );
    }
    if (entry === "login") {
      redirect(loginPath(returnPath));
    }
    if (sessionEmail) {
      resumeDraft = await loadOwnerSessionDraft(sessionEmail, sessionIdQuery);
    }
    if (entry === "grant" && !resumeDraft) {
      const q = new URLSearchParams();
      for (const key of [
        "session_id",
        "email",
        "company",
        "document_id",
        "entity_id",
        "bereich",
        "basis",
        "modus",
        "schritt",
        "modul",
      ] as const) {
        const value = firstQueryValue(params[key]);
        if (value) q.set(key, value);
      }
      redirect(`/api/checkout/grant?${q.toString()}`);
    }
  }
  const sessionId = sessionIdQuery || checkoutGrant?.sessionId || "";
  const requestedSchritt = firstQueryValue(params.schritt) ?? "";
  const requestedModul = firstQueryValue(params.modul) ?? "";
  const initialStepId = /^step-[A-Za-z0-9]+$/.test(requestedSchritt) || requestedSchritt === ABSCHLUSS_SCHRITT ? requestedSchritt : "";
  const focusModulId = /^m\d{2}$/.test(requestedModul) ? requestedModul : "";
  const email = firstQueryValue(params.email);
  const company = firstQueryValue(params.company);
  const documentId = firstQueryValue(params.document_id);
  const requestedEntityId = firstQueryValue(params.entity_id) ?? "";
  const requestedBereich = firstQueryValue(params.bereich) ?? "";
  const bereich = isBereichId(requestedBereich) ? requestedBereich : "";
  const basisId = firstQueryValue(params.basis) ?? "";
  const modus = (firstQueryValue(params.modus) ?? "").toLowerCase();
  // Default for new intakes: Gesamtdokument. Opt out with ?modus=bereich.
  const gesamtMode = modus !== "bereich" && (modus === "gesamt" || !bereich);

  // Weiterer Bereich für eine Firma mit bestehender Dokumentation: kein neuer Checkout.
  if (basisId) {
    const basisRow = await findDocumentById(basisId);
    const family = basisRow ? await listDocumentFamily(basisRow.documentId) : [];
    const write = basisRow
      ? authorizeDeliveredWrite({ sessionEmail, rows: family.length > 0 ? family : [basisRow] })
      : null;
    const ownedBasis = write?.ok && write.kind === "owner" ? write : null;
    let existingBereiche: string[] = [];
    let base = ownedBasis?.row ?? null;
    let gesamtStart: IntakeAnswers | null = null;
    if (basisRow && ownedBasis) {
      base = ownedBasis.row;
      const owned = sessionEmail ? await listDocumentsByEmail(sessionEmail) : family;
      const sameFirm = owned.filter(
        (row) => (row.entityId || "") === (basisRow.entityId || ""),
      );
      const latestOfFirm = groupDocumentFamilies(sameFirm).map((item) => item.latest);
      existingBereiche = [
        ...new Set(latestOfFirm.map((item) => bereichIdOf(answersFromSheetRow(item)))),
      ];
      if (modus === "gesamt") {
        // Gesamtdokument aus allen bisherigen Bereichs-Dokumentationen der Firma.
        const ordered = [base, ...latestOfFirm.filter((item) => item.documentId !== base?.documentId)]
          .filter((item): item is NonNullable<typeof item> => Boolean(item))
          .map((item) => answersFromSheetRow(item));
        gesamtStart = answersForGesamt(ordered, basisRow.company);
      }
    }
    const basisEntity =
      basisRow?.entityId && sessionEmail
        ? await getOwnedEntity(basisRow.entityId, sessionEmail)
        : null;
    return (
      <>
        <SiteHeader backHref="/account" backLabel="← Zum Konto" />
        <main className="wrap page">
          {!basisRow ? (
            <EditGate loggedIn={Boolean(sessionEmail)} />
          ) : write && !write.ok && write.status === 401 ? (
            <LoginToChange nextPath={returnPath} />
          ) : !ownedBasis || !base ? (
            <EditGate loggedIn={Boolean(sessionEmail)} />
          ) : (
            <IntakeForm
            previewReadOnly={await isPreviewSession()}
              key={`${base.documentId}-${gesamtStart ? "gesamt" : bereich}`}
              loginHref={loginPath(returnPath)}
              session={identityFromSheetRow(ownedBasis.row)}
              initialAnswers={
                gesamtStart ??
                answersForNewBereich(
                  answersFromSheetRow(base),
                  bereich || BELEGFLUSS,
                  basisRow.company,
                )
              }
              gesamtMode={Boolean(gesamtStart)}
              initialEntityId={basisRow.entityId}
              initialStepId={initialStepId}
              focusModulId={focusModulId}
              areaBaseDocumentId={basisRow.documentId}
              existingBereiche={existingBereiche}
              firm={firmFromEntity(basisEntity, basisRow.company)}
              stripeTestMode={isStripeTestMode()}
            />
          )}
        </main>
        <SiteFooter />
      </>
    );
  }

  let sourceRow = documentId ? await findDocumentById(documentId) : null;
  if (!sourceRow && sessionId) {
    sourceRow = await findLatestDocumentByStripeSessionId(sessionId);
  }

  if (sourceRow) {
    const resolvedRow = sourceRow;
    const family = await listDocumentFamily(resolvedRow.documentId);
    const source =
      family.find((row) => row.documentId === resolvedRow.documentId) ??
      family.at(-1) ??
      resolvedRow;
    const write = authorizeDeliveredWrite({
      sessionEmail,
      rows: family.length > 0 ? family : [source],
    });
    const owned = write.ok && write.kind === "owner" ? write : null;
    const latest = owned?.row ?? null;
    const ownedFamily = family.filter((row) => emailsEqual(row.email, owned?.ownerEmail ?? ""));
    const sourceEntity =
      latest?.entityId && sessionEmail ? await getOwnedEntity(latest.entityId, sessionEmail) : null;

    return (
      <>
        <SiteHeader backHref="/" backLabel="← Zur Startseite" />
        <main className="wrap page">
          {write.ok === false && write.status === 401 ? (
            <LoginToChange nextPath={returnPath} />
          ) : !latest ? (
            <EditGate loggedIn={Boolean(sessionEmail)} />
          ) : (
            <IntakeForm
            previewReadOnly={await isPreviewSession()}
              key={latest.documentId}
              loginHref={loginPath(returnPath)}
              session={identityFromSheetRow(latest)}
              initialAnswers={answersFromSheetRow(latest)}
              sourceDocumentId={latest.documentId}
              nextVersion={nextVersionNumber(ownedFamily.length > 0 ? ownedFamily : [source])}
              initialEntityId={latest.entityId}
              initialStepId={initialStepId}
              focusModulId={focusModulId}
              firm={firmFromEntity(sourceEntity, latest.company)}
              stripeTestMode={isStripeTestMode()}
            />
          )}
        </main>
        <SiteFooter />
      </>
    );
  }

  if (documentId) {
    return (
      <>
        <SiteHeader backHref="/" backLabel="← Zur Startseite" />
        <main className="wrap page">
          <EditGate loggedIn={Boolean(sessionEmail)} />
        </main>
        <SiteFooter />
      </>
    );
  }

  // Neuer Browser: Login reicht, wenn der Server-Entwurf dieser Mail gehört.
  // Ohne Entwurf bleibt der Checkout-Nachweis Pflicht.
  if (resumeDraft && sessionEmail && sessionId) {
    const resumeSession = {
      email: resumeDraft.email,
      company: openDraftCompany(resumeDraft) || company || "",
      stripeSessionId: sessionId,
      stripeCustomerId: "",
      stub: isStubCheckoutSessionId(sessionId),
      entityId: resumeDraft.entityId || undefined,
    };
    const entities = await listEntitiesByEmail(sessionEmail);
    const ownedEntity = requestedEntityId
      ? await getOwnedEntity(requestedEntityId, sessionEmail)
      : null;
    const initialEntityId =
      ownedEntity?.entityId ||
      resumeDraft.entityId ||
      (entities.length === 1 ? entities[0]?.entityId ?? "" : "");
    return (
      <>
        <SiteHeader backHref="/" backLabel="← Zur Startseite" />
        <main className="wrap page">
          <IntakeForm
            previewReadOnly={await isPreviewSession()}
            session={resumeSession}
            firm={firmFromCheckout(resumeSession)}
            loginHref={loginPath(returnPath)}
            entities={entityChoices(entities)}
            initialEntityId={initialEntityId}
            initialAnswers={resumeDraft.answers}
            gesamtMode={!openDraftIsBereich(resumeDraft)}
            initialStepId={initialStepId}
            focusModulId={focusModulId}
            stripeTestMode={isStripeTestMode()}
          />
        </main>
        <SiteFooter />
      </>
    );
  }

  // Firm named in the URL, without a checkout session id. An active
  // subscription covers firms 1–5. A comp mailbox keeps the path below.
  // The grant cookie must not replace this firm with the original session.
  // Digistore24-Käufer: aktiver Zugang wie Comp, gesperrter Zugang nicht.
  const ds24Access =
    Boolean(sessionEmail) && !isCompAccessEmail(sessionEmail) && !sessionIdQuery
      ? await hasDs24Access(sessionEmail)
      : false;
  if (!sessionIdQuery && requestedEntityId && !isCompAccessEmail(sessionEmail) && !ds24Access) {
    if (!sessionEmail) redirect(loginPath(returnPath));
    const accountEntities = await listEntitiesByEmail(sessionEmail);
    const ownedEntity = await getOwnedEntity(requestedEntityId, sessionEmail);
    const coverage = await loadIncludedFirmCoverage(sessionEmail);
    const decision = firmStartDecision({
      sessionEmail,
      entityOwnerEmail: ownedEntity?.userEmail ?? "",
      entityId: requestedEntityId,
      firmPosition: ownedEntity ? firmPosition(accountEntities, ownedEntity.entityId) : 0,
      coverage,
    });
    if (decision === "denied") {
      return (
        <>
          <SiteHeader backHref="/account" backLabel="← Zum Konto" />
          <main className="wrap page">
            <EditGate loggedIn />
          </main>
          <SiteFooter />
        </>
      );
    }
    if (decision === "checkout") {
      redirect(`/checkout?entity_id=${encodeURIComponent(requestedEntityId)}`);
    }
    if (decision === "add_firm") redirect("/account#firmen");
    const coveredSession = {
      email: sessionEmail,
      company: ownedEntity?.name || company || "",
      stripeSessionId: "",
      stripeCustomerId: coverage.stripeCustomerId,
      stub: false,
    };
    return (
      <>
        <SiteHeader backHref="/account" backLabel="← Zum Konto" />
        <main className="wrap page">
          <IntakeForm
            previewReadOnly={await isPreviewSession()}
            session={coveredSession}
            firm={firmFromEntity(ownedEntity, coveredSession.company)}
            loginHref={loginPath(returnPath)}
            entities={entityChoices(accountEntities)}
            initialEntityId={ownedEntity?.entityId ?? ""}
            initialAnswers={bereich ? { ...emptyAnswers(), bereich } : undefined}
            gesamtMode
            initialStepId={initialStepId}
            focusModulId={focusModulId}
            stripeTestMode={isStripeTestMode()}
          />
        </main>
        <SiteFooter />
      </>
    );
  }

  // Magic-Link aus der Onboarding-Mail trägt nur next=/intake (ohne session_id).
  // Nach der Anmeldung die letzte bezahlte Checkout-Session weiterführen,
  // sonst zeigt das Intake die Zahlungssperre.
  if (!sessionId && sessionEmail && isStripeConfigured()) {
    const paid = await findLatestPaidCheckoutByEmail(sessionEmail);
    const paidSessionId = paid?.stripeSessionId.trim() ?? "";
    if (paidSessionId) {
      redirect(`/intake?session_id=${encodeURIComponent(paidSessionId)}`);
    }
  }

  let session = sessionId
    ? await resolveCheckoutSession(sessionId)
    : isStripeConfigured() || !devCheckoutStubAllowed()
      ? ({ error: "missing" } as const)
      : {
          email: email || "",
          company: company || "",
          stripeSessionId: "mock_direct",
          stripeCustomerId: "",
          stub: true,
        };

  if (!("error" in session) && session.stub) {
    session.email = email || session.email;
    session.company = company || session.company;
  }

  // Comp: the logged-in mailbox is the entitlement. No Checkout Session,
  // no Stripe lookup, and no order mail.
  if (
    "error" in session &&
    !sessionId &&
    sessionEmail &&
    (isCompAccessEmail(sessionEmail) || ds24Access)
  ) {
    session = {
      email: sessionEmail,
      company: company || "",
      stripeSessionId: "",
      stripeCustomerId: "",
      stub: false,
    };
  }

  // Firmenliste nur mit Login für diese Adresse. Der Checkout-Nachweis
  // öffnet keine bestehenden Firmen.
  const accountEmail = sessionEmail ?? "";
  const entities = accountEmail
    ? await listEntitiesByEmail(accountEmail)
    : [];
  const owned = accountEmail && requestedEntityId
    ? await getOwnedEntity(requestedEntityId, accountEmail)
    : entityById(entities, requestedEntityId);
  const stripeEntityId = !("error" in session) ? session.entityId?.trim() ?? "" : "";
  const stripeOwned =
    accountEmail && stripeEntityId
      ? await getOwnedEntity(stripeEntityId, accountEmail)
      : null;
  const initialEntityId = sessionEmail
    ? owned?.entityId ||
      stripeOwned?.entityId ||
      (entities.length === 1 ? entities[0]?.entityId ?? "" : "")
    : "";
  if (!("error" in session) && !session.company.trim()) {
    const firmName =
      owned?.name || entityById(entities, initialEntityId)?.name || "";
    if (firmName) session.company = firmName;
  }

  if (!("error" in session) && sessionId && !session.stub) {
    const prior = await checkoutAlreadyGranted(sessionId);
    const customer = prior.ownerEmail || session.email.trim().toLowerCase();
    const gate = intakeCheckoutGate({
      sessionEmail,
      customerEmail: customer,
      grantRecorded: prior.granted,
    });
    if (gate === "login") redirect(loginPath(returnPath));
    if (gate === "mismatch" && sessionEmail && customer) {
      return (
        <>
          <SiteHeader backHref="/account" backLabel="← Zum Konto" />
          <main className="wrap page">
            <CheckoutOwnerClash
              signedInEmail={sessionEmail}
              ownerEmail={customer}
              sessionId={sessionId}
              entityId={requestedEntityId}
              failed={handoffFailed}
            />
          </main>
          <SiteFooter />
        </>
      );
    }
  }

  const startQuestionnaire = firstQueryValue(params.fragebogen) === "1";
  const purchaseSessionId =
    !("error" in session) &&
    grantFlag === "set" &&
    !startQuestionnaire &&
    countsInReporting(session.entityId) &&
    !isCompAccessEmail(session.email)
      ? purchaseSessionIdFromCheckout(session)
      : "";
  const continueQuery = new URLSearchParams();
  for (const key of [
    "session_id",
    "email",
    "company",
    "document_id",
    "entity_id",
    "bereich",
    "basis",
    "modus",
    "schritt",
    "modul",
    "grant",
  ] as const) {
    const value = firstQueryValue(params[key]);
    if (value) continueQuery.set(key, value);
  }
  continueQuery.set("fragebogen", "1");

  return (
    <>
      <SiteHeader backHref="/" backLabel="← Zur Startseite" />
      <main className="wrap page">
        {"error" in session ? (
          <IntakeGate error={session.error} sessionId={sessionId} />
        ) : purchaseSessionId ? (
          intakeGuestStartEnabled() && sessionEmail ? (
            <GuestDraftAdopt facts={await paidGuestAdoptFacts(sessionEmail, purchaseSessionId)}>
              <PurchaseThanks
                sessionId={purchaseSessionId}
                valueEur={session.purchaseValueEur}
                continueHref={`/intake?${continueQuery.toString()}`}
              />
            </GuestDraftAdopt>
          ) : (
            <PurchaseThanks
              sessionId={purchaseSessionId}
              valueEur={session.purchaseValueEur}
              continueHref={`/intake?${continueQuery.toString()}`}
            />
          )
        ) : (
          <IntakeForm
            previewReadOnly={await isPreviewSession()}
            session={session}
            firm={firmFromCheckout(session)}
            loginHref={loginPath(returnPath)}
            entities={entityChoices(entities)}
            initialEntityId={initialEntityId}
            initialAnswers={bereich ? { ...emptyAnswers(), bereich } : undefined}
            gesamtMode={gesamtMode}
            initialStepId={initialStepId}
            focusModulId={focusModulId}
            stripeTestMode={isStripeTestMode()}
          />
        )}
      </main>
      <SiteFooter />
    </>
  );
}

/** Gastkauf (GB-76): Browser-Entwurf in den Entwurf der bezahlten Session übernehmen. Bei Lesefehler nichts überschreiben. */
async function paidGuestAdoptFacts(email: string, sessionId: string): Promise<GuestAdoptFacts> {
  const draftKey = normalizeDraftKey({ sessionId, modus: "gesamt" });
  const base = { draftKey, email, entityId: "", modus: "gesamt" as const, targetRevision: 0, openUnpaidCount: 0, sessionId };
  try {
    const stored = await loadIntakeDraft(draftKey);
    const target = stored && !draftIsEmpty(stored) ? stored : null;
    return { ...base, status: "ready", targetExists: Boolean(target), targetRevision: draftRevision(target) };
  } catch {
    return { ...base, status: "unknown", targetExists: true };
  }
}

export default async function IntakePageEntry(props: Parameters<typeof IntakePage>[0]) {
  try {
    return await IntakePage(props);
  } catch (error) {
    if (!isSheetsOutage(error)) throw error;
    return <SheetsPause />;
  }
}
