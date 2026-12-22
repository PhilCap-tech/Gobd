import { ABSCHLUSS_SCHRITT } from "@/lib/abschluss-schritt";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { GuestDraftAdopt } from "@/components/guest-draft-adopt";
import { GuestElsewhereHint } from "@/components/guest-elsewhere-hint";
import { SheetsRetryNotice } from "@/components/sheets-retry-notice";
import { BasisAngabenForm } from "./basis-angaben-form";
import { LoginForm } from "@/app/login/login-form";
import { getSessionEmail } from "@/lib/auth";
import { FRAGEBOGEN_PAKET_PATH, fragebogenEntitiesForQuery, fragebogenHref } from "@/lib/fragebogen";
import { type GuestAdoptFacts } from "@/lib/guest-start";
import { EINSTIEG_KONTO_LEAD, GAST_DANACH_SATZ } from "@/lib/einstieg-unbezahlt-copy";
import { GUEST_LEAD } from "@/lib/guest-start";
import { loadIntakeDraft } from "@/lib/intake-draft";
import { BASIS_H1 } from "@/lib/basis-angaben";
import { DRAFT_DEFAULT_ENTITY, draftIsEmpty, draftRevision, isUnpaidLoginDraft, normalizeDraftKey } from "@/lib/intake-draft-shared";
import { listOpenDraftsForEmail } from "@/lib/open-drafts";
import { isPreviewSession } from "@/lib/preview-session";
import { isSheetsOutage } from "@/lib/sheets-unavailable";
import { PLAN_OFFER_OBJECTION_NOTICE } from "@/lib/plan-copy";
import { intakeGuestStartEnabled, intakeLoginFirstEnabled } from "@/lib/pricing-model";
import { firstQueryValue } from "@/lib/query";
import { listEntitiesByEmail } from "@/lib/store";

/** Hängt paket=mitglied an ein Ziel, wenn die Kachel „Dauerhaft“ gewählt wurde. */
function withMemberChoice(href: string, memberChosen: boolean): string {
  if (!memberChosen) return href;
  return href + (href.includes("?") ? "&" : "?") + "paket=mitglied";
}

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Verfahrensdokumentation Fragebogen: kostenlos starten" },
  description:
    "Verfahrensdokumentation Fragebogen: Grunddaten kostenlos erfassen, Paket wählen (99 € einmalig zzgl. USt), keine Abo-Pflicht. Jetzt starten.",
  robots: { index: false, follow: false },
};

/**
 * Neues Preismodell, Login zuerst (INTAKE_LOGIN_FIRST_ENABLED, im neuen
 * Modell Default an): E-Mail + Anmeldelink vor dem Fragebogen, der Entwurf
 * gehört zum Login (email:-Schlüssel), nach der letzten Frage Paketwahl und
 * Zahlung. Erstellt wird erst nach bestätigter Zahlung (bezahlter Weg /intake).
 */
export default async function FragebogenPage({
  searchParams,
}: {
  searchParams: Promise<{ entity_id?: string | string[]; schritt?: string | string[]; modul?: string | string[]; gast?: string | string[]; paket?: string | string[] }>;
}) {
  if (!intakeLoginFirstEnabled()) redirect("/checkout");
  const params = await searchParams;
  const requestedEntityId = firstQueryValue(params.entity_id) ?? "";
  const requestedSchritt = firstQueryValue(params.schritt) ?? "";
  const requestedModul = firstQueryValue(params.modul) ?? "";
  const initialStepId = /^step-[A-Za-z0-9]+$/.test(requestedSchritt) || requestedSchritt === ABSCHLUSS_SCHRITT ? requestedSchritt : "";
  const focusModulId = /^m\d{2}$/.test(requestedModul) ? requestedModul : "";
  // Kachel „Dauerhaft“ der Startseite (CoS 15.12.): nur die ausdrückliche Wahl paket=mitglied geht bis zur Paketwahl mit.
  const memberChosen = firstQueryValue(params.paket) === "mitglied";
  const prepayHref = memberChosen ? `${FRAGEBOGEN_PAKET_PATH}?paket=mitglied` : FRAGEBOGEN_PAKET_PATH;
  const email = await getSessionEmail();
  const guestStart = intakeGuestStartEnabled();
  if (!email && guestStart) {
    return (
      <>
        <SiteHeader
          crumbs={[
            { name: "Startseite", href: "/" },
            { name: "Fragebogen" },
          ]}
        />
        <main className="wrap page fragebogen-gast">
          <h1>{BASIS_H1}</h1>
          <p className="lead">{GUEST_LEAD}</p>
          <p className="lead">{GAST_DANACH_SATZ}</p>
          <BasisAngabenForm
            gast
            draftKey=""
            entityId=""
            email=""
            initialAnswers={null}
            initialRevision={0}
            paketHref={prepayHref}
            paketGewaehlt={memberChosen}
            fallbackCompany=""
          />
        </main>
        <SiteFooter />
      </>
    );
  }
  if (!email) {
    return (
      <>
        <SiteHeader
          crumbs={[
            { name: "Startseite", href: "/" },
            { name: "Fragebogen" },
          ]}
        />
        <main className="wrap page">
          <h1>Fragebogen kostenlos starten</h1>
          <p className="lead">
            Geben Sie Ihre E-Mail-Adresse ein. Sie erhalten einen Anmeldelink; damit speichern wir Ihre Angaben
            in Ihrem Konto. Bezahlt wird nach Grunddaten und Paketwahl.
          </p>
          <LoginForm
            next={withMemberChoice(fragebogenHref(requestedEntityId, { schritt: initialStepId, modul: focusModulId }), memberChosen)}
            emailHint="Wir benötigen Ihre E-Mail-Adresse, damit wir Ihren Fortschritt speichern können und keine Eingaben verloren gehen. Sie erhalten einen Anmeldelink, ein Passwort brauchen Sie nicht."
            emailNotice={PLAN_OFFER_OBJECTION_NOTICE}
          />
        </main>
        <SiteFooter />
      </>
    );
  }
  let entities;
  try {
    entities = await listEntitiesByEmail(email);
  } catch (error) {
    // Sheets kurz nicht erreichbar (z. B. 429): Hinweis mit „Erneut versuchen“ statt Fehlerseite.
    if (isSheetsOutage(error)) return <SheetsRetryNotice />;
    throw error;
  }
  // entity_id nur aus diesem Konto. `default` lässt den ungebundenen Entwurf.
  // Eine fremde Id fällt auf die erste Firma zurück und wird nicht übernommen.
  const pick = fragebogenEntitiesForQuery(entities, requestedEntityId);
  const chosen = pick.entities[0];
  const kontoDraftKey = normalizeDraftKey({ email, entityId: pick.initialEntityId, modus: "gesamt" });
  const kontoDraft = await loadIntakeDraft(kontoDraftKey).catch(() => null);
  const form = (
    <BasisAngabenForm
      gast={false}
      draftKey={kontoDraftKey}
      entityId={pick.initialEntityId === DRAFT_DEFAULT_ENTITY ? "" : pick.initialEntityId}
      email={email}
      initialAnswers={kontoDraft?.answers ?? null}
      initialRevision={draftRevision(kontoDraft)}
      paketHref={prepayHref}
      paketGewaehlt={memberChosen}
      fallbackCompany={chosen?.name ?? ""}
      previewReadOnly={await isPreviewSession()}
    />
  );
  return (
    <>
      <SiteHeader backHref="/account" backLabel="← Zum Konto" />
      <main className="wrap page">
        <h1>{BASIS_H1}</h1>
        <p className="lead">{EINSTIEG_KONTO_LEAD}</p>
        {guestStart ? <GuestElsewhereHint cameFromGuestFlow={firstQueryValue(params.gast) === "1"} /> : null}
        {guestStart ? <GuestDraftAdopt facts={await guestAdoptFacts(email, pick.initialEntityId)}>{form}</GuestDraftAdopt> : form}
      </main>
      <SiteFooter />
    </>
  );
}

/** Serverlage für die Übernahme. Bei einem Lesefehler nichts überschreiben. */
async function guestAdoptFacts(email: string, entityId: string): Promise<GuestAdoptFacts> {
  const draftKey = normalizeDraftKey({ email, entityId, modus: "gesamt" });
  const base = {
    draftKey,
    email,
    entityId,
    modus: "gesamt" as const,
    targetExists: false,
    targetRevision: 0,
    openUnpaidCount: 0,
  };
  try {
    const open = await listOpenDraftsForEmail(email, { readOnly: await isPreviewSession() });
    const unpaid = open.filter((draft) => isUnpaidLoginDraft(draft));
    const stored = await loadIntakeDraft(draftKey);
    const target = stored && !draftIsEmpty(stored) ? stored : null;
    return {
      ...base,
      status: "ready",
      targetExists: Boolean(target),
      targetRevision: draftRevision(target),
      openUnpaidCount: unpaid.length,
    };
  } catch {
    return { ...base, status: "unknown", targetExists: true };
  }
}
