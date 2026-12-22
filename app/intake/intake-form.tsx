"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnkerSprung } from "@/components/anker-sprung";
import { ModulSeitenLeiste } from "@/components/modul-seiten-leiste";
import {
  ABSCHLUSS_SCHRITT,
  PDF_ERSTELLEN_LABEL,
  PDF_ERSTELLEN_PENDING_LABEL,
  PDF_ERSTELLEN_STATUS_TEXT,
} from "@/lib/abschluss-schritt";
import { useRouter } from "next/navigation";
import { LoginForm } from "@/app/login/login-form";
import { guestFlowLoginNext } from "@/lib/login-wait";
import { applyDateSinceAtCompletion } from "@/lib/intake-field-copy";
import {
  FRAGEBOGEN_PATH,
  parseQuestionnaireStepParams,
  serializeQuestionnaireStepParams,
  stepToQuestionnaireParams,
} from "@/lib/fragebogen";
import {
  GUEST_DEVICE_NOTICE,
  GUEST_SAVE_HINT,
  guestLocalDraftKey,
  guestMayTransferAnswers,
} from "@/lib/guest-start";
import { guestSavePromptVisible } from "@/lib/guest-save-prompt";
import { PLAN_OFFER_OBJECTION_NOTICE } from "@/lib/plan-copy";
import { anmeldungParam } from "@/lib/login-mail-shared";
import {
  fetchRetrying503,
  FINAL_SAVE_FAILED_MESSAGE,
  FINAL_SAVE_RETRIES,
  prepayRedirectAllowed,
  SAVE_PENDING_LABEL,
  SERVER_SAVE_FAILED_HINT,
  autosaveHintVisible,
  autosaveRetryDelayMs,
  draftSavedLineVisible,
  nextSaveFailures,
  savingLabelVisible,
  shouldResumeAutosave,
} from "@/lib/fetch-retry";
import { DraftAutosave } from "@/lib/draft-autosave";
import { DraftLoadNotice } from "@/components/draft-load-notice";
import { draftFormHidden, draftSavesAllowed, loadDraftWithRetry, type DraftLoadState } from "@/lib/draft-load";
import { runDraftConflictRetries, type DraftConflictAttempt } from "@/lib/draft-conflict-retry";
import { measurePageHints } from "@/lib/measure-client";
import { SHEETS_RETRY_MESSAGE } from "@/lib/sheets-unavailable";
import { BereichSelect } from "@/components/bereich-select";
import { FirmaSelect } from "@/components/firma-select";
import { IntakeProgress } from "@/components/intake-progress";
import { IntakeOffenePunkte } from "@/components/intake-offene-punkte";
import { openItemsProgress, reviewOpenItems, type ReviewOpenItem } from "@/lib/intake-offene-punkte";
import { vorschlagSperre } from "@/lib/vorschlag-status";
import { IntakeQuestionnaire, StepError } from "@/components/intake-questionnaire";
import { IntakeStepHeading, useIntakeStepFocus } from "@/components/intake-step-heading";
import {
  VersionChangeFields,
  type VersionChangeDraft,
} from "@/components/version-change-fields";
import type { EntityChoice } from "@/lib/entities";
import { intakeSummary, nichtRelevantBegruendungZeilen } from "@/lib/frage-intake";
import {
  BETRIEBS_CHECK_STEP_ID,
  CATALOG_STEPS,
  MODUL_UEBERSICHT_STEP_ID,
  catalogStepApplies,
  catalogStepIssues,
  firstFreitextIssue,
  intakeFormIssues,
  mitFirmenStammdaten,
  nextApplicableStep,
  paperStepSkipped,
  prefillKnownFacts,
  previousApplicableStep,
  withCatalogDraft,
  type CatalogIssue,
  type FirmFacts,
} from "@/lib/intake-catalog";
import { resumeIntakeStep } from "@/lib/intake-draft-step";
import { requestedStep } from "@/lib/modul-sprung";
import { ensureGesamt, isGesamt, setModulEintrag } from "@/lib/module/status";
import {
  EINSTIEG_WEITER_PAKETAUSWAHL,
  EINSTIEG_WEITER_ZAHLUNG,
  einstiegPaketVorausgewaehlt,
  einstiegUmleitungAufM01,
  istM01Schritt,
} from "@/lib/einstieg-unbezahlt-copy";
import { MODUL_FOOTER_GESPEICHERT, MODUL_FOOTER_SPEICHERN, MODUL_FOOTER_UEBERSICHT, MODUL_FOOTER_VORSCHAU } from "@/lib/modul-footer";
import {
  draftRevision,
  intakeAutosaveDecision,
  normalizeDraftKey,
  parseDraftStepId,
  parseDraftVersionChange,
  preferIntakeSnapshot,
  resolveDraftAfterLoad,
  restoreSavePlan,
  revisionForRestoreFlush,
  type DraftVersionChange,
  type IntakeDraftSnapshot,
} from "@/lib/intake-draft-shared";
import { INTAKE_REVIEW, INTAKE_STEPS } from "@/lib/intake-questions";
import { stripEmptyIntakeCards } from "@/lib/intake-present";
import { customerHubTitle } from "@/lib/account-display";
import { bereichIdOf, bereichLabel } from "@/lib/bereiche";
import type { CheckoutIdentity, IntakeAnswers } from "@/lib/types";
import { emptyAnswers } from "@/lib/types";
import {
  berlinTodayIso,
  versionChangeDraftError,
  versionLabelFromRow,
  visibleIntakeChangeError,
} from "@/lib/versioning";
import { readIntakeDraftEntry, sweepIntakeDrafts } from "@/lib/browser-storage-expiry";

type IntakeFormProps = {
  session: CheckoutIdentity;
  initialAnswers?: IntakeAnswers;
  sourceDocumentId?: string;
  nextVersion?: number;
  entities?: EntityChoice[];
  initialEntityId?: string;
  /** New area document for a company that already has one (no new checkout). */
  areaBaseDocumentId?: string;
  /** Areas the company already documents. */
  existingBereiche?: string[];
  /** Start as 24-Module Gesamtdokument. */
  gesamtMode?: boolean;
  /** Katalog-Schritt, z. B. step-MO aus dem Konto. */
  initialStepId?: string;
  /** Modulzeile in der Übersicht, z. B. m08. */
  focusModulId?: string;
  /** Firmenstammdaten für leere Felder (Name, Anschrift, Steuernummer). */
  firm?: FirmFacts;
  /** Anmeldung, wenn eine gelieferte Fassung ohne Login geändert werden soll. */
  loginHref?: string;
  /**
   * Nur bei Stripe-Test-Key (`sk_test_` / `pk_test_`). Live blendet den
   * Hinweis aus.
   */
  stripeTestMode?: boolean;
  /**
   * Neues Preismodell, Login zuerst (INTAKE_LOGIN_FIRST_ENABLED): nach der
   * letzten Frage nicht absenden, sondern Entwurf speichern und zur Paketwahl
   * (Zahlung) wechseln. Erstellt wird erst nach bestätigter Zahlung.
   */
  prepayHref?: string;
  /**
   * Gaststart: nur localStorage, kein Server-Entwurf und kein Upload.
   * Default aus, dann bleibt der bisherige Ablauf.
   */
  /** Nur-Lese-Vorschau (Vorschau-Link): kein Autosave, kein PUT, kein DELETE. Der Server sperrt zusätzlich mit 403. */
  previewReadOnly?: boolean;
  guestMode?: boolean;
};

/** Random id for this page and for each submit. */
function newClientId(): string {
  const cryptoApi = globalThis.crypto;
  if (typeof cryptoApi?.randomUUID === "function") return cryptoApi.randomUUID();
  const bytes = new Uint8Array(16);
  cryptoApi.getRandomValues(bytes);
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function checkoutBilling(firm: FirmFacts | undefined): Pick<
  FirmFacts,
  "billingLine1" | "billingPostalCode" | "billingCity"
> {
  return {
    billingLine1: firm?.billingLine1,
    billingPostalCode: firm?.billingPostalCode,
    billingCity: firm?.billingCity,
  };
}

function firmFactsFor(
  entityId: string,
  entities: EntityChoice[],
  firm: FirmFacts | undefined,
  company: string,
): FirmFacts {
  const billing = checkoutBilling(firm);
  const selected = entities.find((item) => item.entityId === entityId);
  if (selected) {
    return {
      name: selected.name,
      street: selected.street,
      zip: selected.zip,
      city: selected.city,
      stnr: selected.stnr,
      ustId: selected.ustId,
      ...billing,
    };
  }
  if (
    firm &&
    (firm.name ||
      firm.street ||
      firm.city ||
      firm.stnr ||
      firm.ustId ||
      firm.billingCity ||
      firm.billingLine1 ||
      firm.billingPostalCode)
  ) {
    return { ...firm, name: firm.name || company };
  }
  return { name: company, ...billing };
}

/**
 * Ohne Eingabe: Der Stand entspricht dem Server, wenn Antworten und Änderungsangaben gleich sind.
 * Der Schritt zählt nicht. Der Modulstatus darf abweichen, weil das bloße Öffnen eines Moduls
 * ihn auf „Im Tool beschreiben“ stellt; diese Umstellung wird erst mit der nächsten Eingabe gespeichert.
 */
function answersUnchangedExceptModuleStatus(serverKey: string, answers: IntakeAnswers, change: unknown): boolean {
  const current = serverStateKey(answers, change);
  if (current === serverKey) return true;
  try {
    const server = JSON.parse(serverKey) as { answers: IntakeAnswers; change: unknown };
    const now = JSON.parse(current) as { answers: IntakeAnswers; change: unknown };
    if (JSON.stringify(server.change ?? null) !== JSON.stringify(now.change ?? null)) return false;
    const withoutStatus = (a: IntakeAnswers) => {
      const copy = { ...a } as IntakeAnswers & { module?: Record<string, unknown> };
      if (copy.module && typeof copy.module === "object") {
        const m = { ...(copy.module as Record<string, unknown>) };
        delete m.status;
        copy.module = m as IntakeAnswers["module"];
      }
      return copy;
    };
    return JSON.stringify(withoutStatus(server.answers)) === JSON.stringify(withoutStatus(now.answers));
  } catch {
    return false;
  }
}

/** Vergleichsschlüssel des Server-Stands: Antworten und Änderungsangaben, ohne Schritt. */
function serverStateKey(answers: IntakeAnswers, change: unknown): string {
  return JSON.stringify({ answers: stripEmptyIntakeCards(answers), change: change ?? null });
}

/** Startzustand: angefragter Schritt (ein Modul wird dafür geöffnet), sonst der erste Schritt. */
function resolveInitialStart(
  answers: IntakeAnswers,
  stepId?: string,
  modulId?: string,
): { answers: IntakeAnswers; step: number } {
  const req = requestedStep(answers, stepId, modulId);
  if (stepId === ABSCHLUSS_SCHRITT && isGesamt(req.answers)) {
    return { answers: req.answers, step: INTAKE_STEPS.length };
  }
  return {
    answers: req.answers,
    step: req.step ?? nextApplicableStep(-1, req.answers),
  };
}

function startAnswers(
  initial: IntakeAnswers | undefined,
  company: string,
  gesamtMode: boolean,
  firm: FirmFacts,
): IntakeAnswers {
  const start = withCatalogDraft(initial ?? emptyAnswers(), firm.name || company);
  const base = gesamtMode || isGesamt(start) ? ensureGesamt(start) : start;
  return prefillKnownFacts(base, firm);
}


/** Login-Ziel aus dem Gast-Fragebogen: behält ?schritt=/ ?modul= und setzt gast=1. */
function guestQuestionnaireLoginNext(stepIndex: number): string {
  const search = typeof window === "undefined" ? "" : window.location.search;
  const href = serializeQuestionnaireStepParams(
    search,
    stepToQuestionnaireParams(CATALOG_STEPS[stepIndex]?.id),
    FRAGEBOGEN_PATH,
  );
  return /(?:\?|&)gast=1(?:&|$)/.test(href) ? href : guestFlowLoginNext(href);
}

export function IntakeForm({
  session,
  initialAnswers,
  sourceDocumentId,
  nextVersion,
  entities = [],
  initialEntityId = "",
  areaBaseDocumentId,
  existingBereiche = [],
  gesamtMode = false,
  initialStepId = "",
  focusModulId = "",
  firm,
  loginHref = "",
  stripeTestMode = false,
  prepayHref = "",
  guestMode = false,
  previewReadOnly = false,
}: IntakeFormProps) {
  const facts = firmFactsFor(initialEntityId, entities, firm, session.company);
  const companyLabel = customerHubTitle(session.company, "");
  const nextVersionLabel = nextVersion
    ? versionLabelFromRow({ version: String(nextVersion) })
    : "n+1";
  const router = useRouter();
  const [start] = useState(() =>
    resolveInitialStart(
      startAnswers(initialAnswers, session.company, gesamtMode, facts),
      initialStepId,
      focusModulId,
    ),
  );
  const [step, setStep] = useState(start.step);
  useIntakeStepFocus(step);
  const [entityId, setEntityId] = useState(initialEntityId);
  const [answers, setAnswers] = useState<IntakeAnswers>(start.answers);
  const liveFacts = firmFactsFor(entityId, entities, firm, session.company);
  // Erster Schritt des Modus: Gesamt beginnt mit dem Betriebs-Check, Bereichs-VDs mit Schritt A.
  const firstStep = nextApplicableStep(-1, answers);
  const [error, setError] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);
  /** F6: Absenden wegen fehlender Begründung blockiert, Link zur Modulübersicht. */
  const [grundModulLink, setGrundModulLink] = useState(false);
  const [showGaps, setShowGaps] = useState(false);
  const [scrollTick, setScrollTick] = useState(0);
  const [scrollIssue, setScrollIssue] = useState<CatalogIssue | null>(null);
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [saving, setSaving] = useState(false);
  const [change, setChange] = useState<VersionChangeDraft>({
    validFrom: "",
    validTo: "",
    changeSummary: "",
    changedBy: session.email,
  });
  const [draftRestored, setDraftRestored] = useState(false);
  const saveBlockedRef = useRef(false);
  /** Autosave reached the server but was not stored (e.g. 503 after retries). */
  const [saveFailures, setSaveFailures] = useState(0);
  /** True after the server has stored this draft. The saved line uses only this. */
  const [serverSaved, setServerSaved] = useState(false);
  /** Erst nach einer echten Änderung durch den Nutzer: kleines „Gespeichert“ statt großer Leiste. */
  const [userEdited, setUserEdited] = useState(false);
  const [overviewReturn, setOverviewReturn] = useState<number | null>(null);
  /** Final save before the package choice failed: no redirect, retry button. */
  const [finalSaveFailed, setFinalSaveFailed] = useState(false);
  /** Gast: Paketwahl erst nach Anmeldung, ohne die Antworten zu senden. */
  const guestModeRef = useRef(guestMode);
  const previewReadOnlyRef = useRef(previewReadOnly);
  /** Letzter Server-Stand (Antworten + Änderung). null: noch nicht geladen oder kein Server-Entwurf. */
  const serverStateRef = useRef<string | null>(null);
  const serverAnswersRef = useRef<IntakeAnswers | null>(null);
  /** Seit dem Laden hat jemand etwas eingegeben oder übernommen. */
  const userInputRef = useRef(false);
  /** Ein neuerer lokaler Stand (Reload vor dem Speichern) darf nachgereicht werden. */
  const flushPendingRef = useRef(false);
  /** Antworten des neueren lokalen Stands, der nachgereicht werden darf. */
  const flushAnswersRef = useRef<IntakeAnswers | null>(null);
  // Entwurf: localStorage (Fallback) + Server (gerätübergreifend).
  const draftKey = normalizeDraftKey({
    sessionId: session.stripeSessionId,
    documentId: sourceDocumentId,
    areaFromDocumentId: areaBaseDocumentId,
    email: session.email,
    entityId: initialEntityId || entityId,
    modus: gesamtMode ? "gesamt" : "bereich",
  });
  const localDraftKey = guestMode
    ? guestLocalDraftKey()
    : `gobd-intake-draft:${draftKey || session.stripeSessionId || "neu"}`;
  const [draftReady, setDraftReady] = useState(false);
  /** Saving stays locked until the stored Entwurf was loaded; a failed load never shows an editable empty form. */
  const [loadState, setLoadState] = useState<DraftLoadState>("loading");
  const loadStateRef = useRef<DraftLoadState>("loading");
  const [serverDraftAt, setServerDraftAt] = useState("");
  const revisionRef = useRef(0);
  /** True from the submit click until the submit failed. No autosave meanwhile. */
  const submittingRef = useRef(false);
  /** This page. Sent with every save; the submit closes it on the server. */
  const [formId, setFormId] = useState(() => newClientId().replace(/-/g, ""));
  /** Same submit id for every retry of the same payload. */
  const submitIdRef = useRef<{ id: string; payload: string } | null>(null);
  /** Last state the server confirmed; an equal save is not sent. */
  const lastSavedRef = useRef("");
  /** True when the bounded 409 retries gave up. The final save must not start another tight series. */
  const conflictGaveUpRef = useRef(false);
  const lastSnapshotRef = useRef("");
  const baselineRef = useRef<string | false>("");
  const answersRef = useRef(answers);
  const stepRef = useRef(step);
  const changeRef = useRef(change);
  const liveFactsRef = useRef(liveFacts);
  const serverDraftAtRef = useRef("");
  const draftReadyRef = useRef(false);
  const formDirtyRef = useRef(false);
  const initialFormRef = useRef<{
    answers: IntakeAnswers;
    step: number;
    change: VersionChangeDraft;
  } | null>(null);
  const draftMetaRef = useRef({
    draftKey,
    localDraftKey,
    sessionId: session.stripeSessionId,
    documentId: sourceDocumentId,
    areaFromDocumentId: areaBaseDocumentId,
    email: session.email,
    entityId: entityId || initialEntityId,
    modus: gesamtMode ? "gesamt" : "bereich",
  });
  useLayoutEffect(() => {
    answersRef.current = answers;
    stepRef.current = step;
    changeRef.current = change;
    liveFactsRef.current = liveFacts;
    serverDraftAtRef.current = serverDraftAt;
    draftReadyRef.current = draftReady;
    if (initialFormRef.current == null) {
      initialFormRef.current = {
        answers: JSON.parse(JSON.stringify(answers)) as IntakeAnswers,
        step,
        change: { ...change },
      };
      baselineRef.current = JSON.stringify({ answers, step, change });
    }
    formDirtyRef.current = JSON.stringify({ answers, step, change }) !== baselineRef.current;
    draftMetaRef.current = {
      draftKey,
      localDraftKey,
      sessionId: session.stripeSessionId,
      documentId: sourceDocumentId,
      areaFromDocumentId: areaBaseDocumentId,
      email: session.email,
      entityId: entityId || initialEntityId,
      modus: gesamtMode ? "gesamt" : "bereich",
    };
  });

  const stepHistoryRef = useRef(0);
  const syncStepUrl = useCallback((target: number, historyMode: "push" | "replace") => {
    if (typeof window === "undefined") return;
    const href = serializeQuestionnaireStepParams(
      window.location.search,
      // Hotfix: Die Abschluss-Seite hat keine Katalog-Schritt-Id. Bisher fiel ?schritt=abschluss dabei aus der
      // Adresse; der folgende Server-Render ohne schritt lud den Entwurf erneut und stellte den gespeicherten
      // Schritt wieder her (angemeldet unbezahlt: Sprung von der Abschluss-Seite auf M01).
      stepToQuestionnaireParams(target === INTAKE_STEPS.length ? ABSCHLUSS_SCHRITT : CATALOG_STEPS[target]?.id),
      window.location.pathname,
    );
    const current = `${window.location.pathname}${window.location.search}`;
    if (href === current) return;
    if (historyMode === "push") {
      stepHistoryRef.current += 1;
      router.push(href, { scroll: false });
    } else {
      router.replace(href, { scroll: false });
    }
  }, [router]);
  const goToStep = useCallback((target: number, historyMode: "push" | "replace" = "push") => {
    setStep(target);
    syncStepUrl(target, historyMode);
  }, [syncStepUrl]);
  const goBackStep = useCallback(() => {
    const prev = Math.max(
      nextApplicableStep(-1, answersRef.current),
      previousApplicableStep(stepRef.current, answersRef.current),
    );
    if (prev === stepRef.current) return;
    if (stepHistoryRef.current > 0) {
      stepHistoryRef.current -= 1;
      router.back();
      return;
    }
    goToStep(prev, "push");
  }, [goToStep, router]);
  useEffect(() => {
    function onPop() {
      const parsed = parseQuestionnaireStepParams(window.location.search);
      if (parsed.schritt === ABSCHLUSS_SCHRITT && isGesamt(answersRef.current)) {
        setStep(INTAKE_STEPS.length);
        return;
      }
      const req = requestedStep(answersRef.current, parsed.schritt, parsed.modul);
      if (req.geoeffnet) {
        answersRef.current = req.answers;
        setAnswers(req.answers);
      }
      setStep(req.step ?? nextApplicableStep(-1, answersRef.current));
    }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const writeLocalDraft = useCallback((revision: number) => {
    const savedAt = new Date().toISOString();
    const snapshot: IntakeDraftSnapshot = {
      answers: stripEmptyIntakeCards(answersRef.current),
      step: stepRef.current,
      stepId: CATALOG_STEPS[stepRef.current]?.id,
      savedAt,
      revision,
      change: { ...changeRef.current },
    };
    try {
      window.localStorage.setItem(draftMetaRef.current.localDraftKey, JSON.stringify(snapshot));
    } catch {
      // Speicher voll oder gesperrt
    }
    return snapshot;
  }, []);

  /** Resolves true only when the server holds this state (saved now or before). */
  const postServerDraft = useCallback((
    revision: number,
    keepalive = false,
    signal?: AbortSignal,
    retries = 1,
  ): Promise<boolean> => {
    // Nur-Lese-Vorschau: kein Speicherweg erreicht den Server.
    if (previewReadOnlyRef.current) return Promise.resolve(true);
    // Gast: Autosave, Reload-Flush, pagehide und Final-Save enden hier, vor jedem fetch.
    if (!guestMayTransferAnswers(guestModeRef.current)) return Promise.resolve(false);
    const meta = draftMetaRef.current;
    if (!meta.draftKey || revision <= 0) return Promise.resolve(false);
    if (submittingRef.current) return Promise.resolve(false);
    if (!draftSavesAllowed(loadStateRef.current)) return Promise.resolve(false);
    conflictGaveUpRef.current = false;

    const attempt = async (): Promise<DraftConflictAttempt> => {
      if (submittingRef.current || signal?.aborted) return "aborted";
      if (!draftSavesAllowed(loadStateRef.current)) return "stopped";
      const revisionNow = revisionRef.current;
      if (revisionNow <= 0) return "stopped";
      // Read refs at this attempt. A retry must not reuse the body that just conflicted.
      const answersNow = stripEmptyIntakeCards(answersRef.current);
      const stepNow = stepRef.current;
      const changeNow = { ...changeRef.current };
      const stepIdNow = CATALOG_STEPS[stepNow]?.id;
      const saveKey = JSON.stringify({
        draftKey: meta.draftKey,
        answers: answersNow,
        step: stepNow,
        stepId: stepIdNow,
        change: changeNow,
      });
      // Ohne Eingabe: Stand entspricht dem Server (Antworten und Änderung, Schritt zählt nicht).
    // Schrittwechsel, Modulsprung und Vorbelegung beim bloßen Öffnen schreiben nichts.
    if (
      !userInputRef.current &&
      !(flushPendingRef.current && flushAnswersRef.current && JSON.stringify(stripEmptyIntakeCards(flushAnswersRef.current)) !== JSON.stringify(serverAnswersRef.current)) &&
      serverStateRef.current !== null &&
      answersUnchangedExceptModuleStatus(serverStateRef.current, answersNow, changeNow)
    ) {
      return Promise.resolve("saved");
    }
    if (saveKey === lastSavedRef.current) {
        setSaveFailures(0);
        setServerSaved(true);
        return "saved";
      }
      const savedAt = new Date().toISOString();
      try {
        // Erst beim echten Senden: ein Aufruf ohne PUT (bloßes Öffnen) zeigt kein „Wird gespeichert…“.
        setSaving(true);
        const response = await fetchRetrying503(
          "/api/intake/draft",
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            keepalive,
            signal,
            body: JSON.stringify({
              draftKey: meta.draftKey,
              sessionId: meta.sessionId,
              documentId: meta.documentId,
              areaFromDocumentId: meta.areaFromDocumentId,
              email: meta.email,
              entityId: meta.entityId,
              modus: meta.modus,
              step: stepNow,
              stepId: stepIdNow,
              answers: answersNow,
              revision: revisionNow,
              change: changeNow,
              clientUpdatedAt: serverDraftAtRef.current || savedAt,
              formId,
              ...measurePageHints(),
            }),
          },
          // One retry with a growing wait: the next edit saves again anyway.
          { retries, backoff: true },
        );
        if (submittingRef.current || signal?.aborted) return "aborted";
        if (response.status === 401) {
          setNeedsLogin(true);
          setError("Bitte melden Sie sich an, um Ihre Angaben zu ändern.");
          return "stopped";
        }
        if (response.status === 413 || response.status === 429) {
          // Neues Modell: Entwurf zu groß bzw. zu viele offene Entwürfe.
          const data = (await response.json().catch(() => ({}))) as { error?: string };
          saveBlockedRef.current = true;
          setError(data.error || "Speichern fehlgeschlagen. Bitte versuchen Sie es erneut.");
          return "stopped";
        }
        saveBlockedRef.current = false;
        if (response.status === 409) {
          const data = (await response.json()) as {
            draft?: { answers: IntakeAnswers; step: number; updatedAt: string; revision?: number };
          };
          const serverRev = draftRevision(data.draft);
          // This view's latest answers stay. Only the revision floor moves up,
          // never down, so the retry is not an older body.
          if (serverRev > revisionRef.current) revisionRef.current = serverRev;
          writeLocalDraft(revisionRef.current);
          if (data.draft?.updatedAt) setServerDraftAt(data.draft.updatedAt);
          return "conflict";
        }
        if (response.ok) {
          const data = (await response.json()) as { draft?: { updatedAt?: string } };
          lastSavedRef.current = saveKey;
          serverStateRef.current = serverStateKey(answersNow, changeNow);
          flushPendingRef.current = false;
          flushAnswersRef.current = null;
          if (data.draft?.updatedAt) setServerDraftAt(data.draft.updatedAt);
          setSaveFailures((n) => nextSaveFailures(n, true));
          setServerSaved(true);
          return "saved";
        }
        // 503 after the retries (or another server error): kept locally only.
        setSaveFailures((n) => nextSaveFailures(n, false));
        return "failed";
      } catch {
        // offline: localStorage reicht als Fallback
        if (!signal?.aborted) setSaveFailures((n) => nextSaveFailures(n, false));
        return signal?.aborted ? "aborted" : "failed";
      }
    };

    return runDraftConflictRetries({
      attempt,
      aborted: () => Boolean(signal?.aborted || submittingRef.current),
    })
      .then((outcome) => {
        if (outcome === "saved") return true;
        if (outcome === "conflict") {
          conflictGaveUpRef.current = true;
          setSaveFailures((n) => nextSaveFailures(n, false));
        }
        return false;
      })
      .finally(() => setSaving(false));
  }, [formId, writeLocalDraft]);
  const [autosave] = useState(() => new DraftAutosave());
  useEffect(() => {
    autosave.setSend((signal) =>
      postServerDraft(revisionRef.current, false, signal).then(() => undefined),
    );
  }, [autosave, postServerDraft]);
  // Hint „… Wir versuchen es erneut.“: retry on its own (5 s, doubled, max 60 s).
  useEffect(() => {
    if (saveFailures === 0) return;
    const timer = window.setTimeout(() => autosave.request(), autosaveRetryDelayMs(saveFailures));
    return () => window.clearTimeout(timer);
  }, [autosave, saveFailures]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let local: IntakeDraftSnapshot | null = null;
      try {
        // 30-Tage-Ablauf im Browser (lib/browser-storage-expiry.ts); nur lokal, Server-Entwurf unberührt.
        const now = Date.now();
        sweepIntakeDrafts(window.localStorage, now);
        const raw = readIntakeDraftEntry(window.localStorage, localDraftKey, now);
        if (raw) {
          const parsed = JSON.parse(raw) as IntakeDraftSnapshot;
          if (parsed.answers && typeof parsed.answers === "object") {
            const change = parseDraftVersionChange(parsed.change);
            local = {
              answers: parsed.answers,
              step: Number(parsed.step) || 0,
              stepId: parseDraftStepId(parsed.stepId),
              savedAt: parsed.savedAt ?? "",
              revision: draftRevision(parsed),
              ...(change ? { change } : {}),
            };
          }
        }
      } catch {
        // kein localStorage
      }
      let server: IntakeDraftSnapshot | null = null;
      if (draftKey && guestMayTransferAnswers(guestModeRef.current)) {
        // A failed load is retried. If it still fails, nothing is restored and nothing is saved.
        const loaded = await loadDraftWithRetry({
          cancelled: () => cancelled,
          onRetry: () => {
            if (!cancelled) setLoadState("retrying");
          },
          load: async () => {
            const params = new URLSearchParams({ draftKey });
            if (session.stripeSessionId) params.set("sessionId", session.stripeSessionId);
            const response = await fetch(`/api/intake/draft?${params}`, { cache: "no-store" });
            if (!response.ok) throw new Error("draft load " + response.status);
            return (await response.json()) as {
              draft?: {
                answers: IntakeAnswers;
                step: number;
                stepId?: string;
                updatedAt: string;
                revision?: number;
                change?: DraftVersionChange;
              } | null;
            };
          },
        });
        if (cancelled) return;
        if (!loaded.ok) {
          loadStateRef.current = "failed";
          setLoadState("failed");
          return;
        }
        const data = loaded.value;
        if (data.draft?.answers) {
          const change = parseDraftVersionChange(data.draft.change);
          server = {
            answers: data.draft.answers,
            step: Number(data.draft.step) || 0,
            stepId: parseDraftStepId(data.draft.stepId),
            savedAt: data.draft.updatedAt,
            revision: draftRevision(data.draft),
            ...(change ? { change } : {}),
          };
          setServerDraftAt(data.draft.updatedAt);
          serverAnswersRef.current = stripEmptyIntakeCards(data.draft.answers);
        }
      }
      if (cancelled) return;
      loadStateRef.current = "ok";
      setLoadState("ok");
      const chosen = preferIntakeSnapshot(server, local);
      const initial = initialFormRef.current;
      // Only text typed on this page view blocks a restore. A dirty flag or a
      // revision floor from an earlier save must not keep the empty start form.
      const untouched =
        initial != null &&
        stepRef.current === initial.step &&
        JSON.stringify(answersRef.current) === JSON.stringify(initial.answers);
      const decision = resolveDraftAfterLoad({
        saved: chosen,
        localEdited: !untouched,
        localRevision: revisionRef.current,
        current: {
          answers: answersRef.current,
          step: stepRef.current,
          change: changeRef.current,
        },
      });
      revisionRef.current = decision.revision;
      if (serverAnswersRef.current) {
        serverStateRef.current = serverStateKey(serverAnswersRef.current, decision.restored ? decision.change : changeRef.current);
      }
      if (decision.restored) {
        const stripped = stripEmptyIntakeCards(decision.answers);
        const scoped = gesamtMode || isGesamt(stripped) ? ensureGesamt(stripped) : stripped;
        const prefilled = prefillKnownFacts(scoped, liveFactsRef.current);
        // Ein ausdrücklich angefragter Schritt (?schritt=, ?modul=) gewinnt gegen den gespeicherten Stand.
        const req = requestedStep(prefilled, initialStepId, focusModulId);
        const abschlussAngefragt = initialStepId === ABSCHLUSS_SCHRITT && isGesamt(prefilled);
        const restoredAnswers = req.answers;
        const restoredStep = abschlussAngefragt
          ? INTAKE_STEPS.length
          : req.step ??
          resumeIntakeStep({
            step: decision.step,
            stepId: chosen?.stepId,
            answers: restoredAnswers,
          });
        const plan = restoreSavePlan(server, chosen);
        if (plan.savedAt) {
          setServerDraftAt(plan.savedAt);
          setServerSaved(true);
        }
        const restoredChange = decision.change;
        answersRef.current = restoredAnswers;
        stepRef.current = restoredStep;
        changeRef.current = restoredChange;
        baselineRef.current = JSON.stringify({
          answers: restoredAnswers,
          step: restoredStep,
          change: restoredChange,
        });
        lastSnapshotRef.current = baselineRef.current;
        setAnswers(restoredAnswers);
        setStep(restoredStep);
        syncStepUrl(restoredStep, "replace");
        setChange(restoredChange);
        setDraftRestored(true);
        // Der Debounce schreibt erst bei der nächsten Eingabe. Der Reload
        // würde den neueren lokalen Stand sonst nie nachreichen.
        if (plan.flush) {
          flushPendingRef.current = true;
          flushAnswersRef.current = chosen?.answers ?? null;
          const revision = revisionForRestoreFlush(revisionRef.current);
          revisionRef.current = revision;
          writeLocalDraft(revision);
          void postServerDraft(revision);
        }
      }
      setDraftReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [draftKey, focusModulId, initialStepId, localDraftKey, session.stripeSessionId]);
  useEffect(() => {
    if (!draftReady) return;
    const snapshot = JSON.stringify({ answers, step, change });
    // The untouched prefill is not a user draft. Saving it used to win the
    // reload and looked like only the company field had been restored.
    // After the first change the baseline is dropped, so a later return to
    // the load state (e.g. deselecting a status chip) is saved as well.
    const decision = intakeAutosaveDecision(snapshot, baselineRef.current);
    baselineRef.current = decision.nextBaseline;
    if (!decision.persist) return;
    let revision = revisionRef.current;
    if (snapshot !== lastSnapshotRef.current) {
      lastSnapshotRef.current = snapshot;
      revision += 1;
      revisionRef.current = revision;
      writeLocalDraft(revision);
    }
    if (!draftKey || revision <= 0 || submittingRef.current) return;
    // One PUT at a time; edits within 1.5 s go out together.
    const timer = window.setTimeout(() => autosave.request(), 1500);
    return () => window.clearTimeout(timer);
  }, [answers, step, change, draftKey, draftReady, autosave, writeLocalDraft]);
  useEffect(() => {
    // Strict Mode ruft das Aufräumen einmal vorweg auf. stop() darf den
    // laufenden Fragebogen nicht stumm lassen; resume() hebt genau das auf.
    autosave.resume();
    return () => autosave.stop();
  }, [autosave]);
  useEffect(() => {
    // Browser Back after a submit restores this page from the bfcache with the
    // submit still "running". Make the form usable again; a repeated submit
    // keeps its submitId and is answered with the stored document.
    function restored(event: PageTransitionEvent) {
      if (!event.persisted) return;
      submittingRef.current = false;
      setPending(false);
      // The old page id was closed by the submit; edits from here on are a new page.
      setFormId(newClientId().replace(/-/g, ""));
      autosave.resume();
    }
    window.addEventListener("pageshow", restored);
    return () => window.removeEventListener("pageshow", restored);
  }, [autosave]);
  useEffect(() => {
    function flush() {
      if (!draftReadyRef.current || submittingRef.current) return;
      const revision = revisionRef.current;
      if (revision <= 0) return;
      const snapshot = JSON.stringify({
        answers: answersRef.current,
        step: stepRef.current,
        change: changeRef.current,
      });
      if (!intakeAutosaveDecision(snapshot, baselineRef.current).persist) return;
      writeLocalDraft(revision);
      void postServerDraft(revision, true);
    }
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, [postServerDraft, writeLocalDraft]);
  function clearDraft() {
    try {
      window.localStorage.removeItem(localDraftKey);
    } catch {
      // ignorieren
    }
    if (draftKey && !previewReadOnlyRef.current && guestMayTransferAnswers(guestModeRef.current)) {
      const params = new URLSearchParams({ draftKey });
      if (session.stripeSessionId) params.set("sessionId", session.stripeSessionId);
      void fetch(`/api/intake/draft?${params}`, { method: "DELETE" }).catch(() => undefined);
    }
    setServerDraftAt("");
  }
  function beginFresh() {
    // Eingeloggt gibt es kein „Neu beginnen“: gespeicherte Antworten werden nicht verworfen.
    if (!guestModeRef.current) return;
    const confirmed = window.confirm(
      "Neu beginnen? Der gespeicherte Entwurf wird verworfen. Angaben, die nur in diesem Entwurf stehen, gehen verloren.",
    );
    if (!confirmed) return;
    const fresh = initialFormRef.current;
    if (!fresh) return;
    clearDraft();
    const snapshot = JSON.stringify({
      answers: fresh.answers,
      step: fresh.step,
      change: fresh.change,
    });
    baselineRef.current = snapshot;
    lastSnapshotRef.current = snapshot;
    revisionRef.current = 0;
    formDirtyRef.current = false;
    setAnswers(JSON.parse(JSON.stringify(fresh.answers)) as IntakeAnswers);
    setStep(fresh.step);
    syncStepUrl(fresh.step, "replace");
    setChange({ ...fresh.change });
    setDraftRestored(false);
    setServerSaved(false);
    setNotice("");
    setError("");
  }
  const isEdit = Boolean(sourceDocumentId);
  const isNewArea = Boolean(areaBaseDocumentId);
  const showFirmSelect = !isEdit && !isNewArea && entities.length > 1;

  const firmMissing = showGaps && step === firstStep && showFirmSelect && !entityId.trim();
  const stepIssues = intakeFormIssues(step, answers, showGaps && !firmMissing);
  const visibleError = visibleIntakeChangeError(
    error,
    versionChangeDraftError(change, { requireSummary: isEdit }),
  );
  useEffect(() => {
    if (!scrollTick || !firmMissing) return;
    const node = document.getElementById("firma-select");
    node?.scrollIntoView({ behavior: "smooth", block: "center" });
    if (node instanceof HTMLElement) node.focus({ preventScroll: true });
  }, [scrollTick, firmMissing]);

  function chooseEntity(nextId: string) {
    userInputRef.current = true;
    setEntityId(nextId);
    const nextFacts = firmFactsFor(nextId, entities, firm, session.company);
    setAnswers((current) => prefillKnownFacts(current, nextFacts));
  }

  function validate(current: number): boolean {
    setError("");
    if (current === firstStep && showFirmSelect && !entityId.trim()) {
      setShowGaps(true);
      setScrollIssue(null);
      setScrollTick((tick) => tick + 1);
      return false;
    }
    const found = catalogStepIssues(current, answers);
    if (found.length) {
      setShowGaps(true);
      setScrollIssue(found[0]);
      setScrollTick((tick) => tick + 1);
      return false;
    }
    setShowGaps(false);
    setScrollIssue(null);
    return true;
  }

  async function submit() {
    // One submit at a time (a double click or a second tap while the first runs).
    if (submittingRef.current) return;
    if (showFirmSelect && !entityId.trim()) {
      setError("Bitte eine Firma wählen.");
      return;
    }
    const overflow = firstFreitextIssue(answers);
    if (overflow) {
      setShowGaps(true);
      goToStep(overflow.step, "replace");
      setScrollIssue(overflow.issue);
      setScrollTick((tick) => tick + 1);
      setError(overflow.issue.message);
      return;
    }
    const changeError = versionChangeDraftError(change, {
      requireSummary: isEdit,
    });
    if (changeError) {
      setError(changeError);
      return;
    }
    if (offeneVorschlaege) {
      setError(offeneVorschlaege.text);
      return;
    }
    setError("");
    setNeedsLogin(false);
    if (prepayHref) {
      if (guestModeRef.current) {
        // Gastkauf (GB-76): Angaben bleiben im Browser, weiter zur Paketwahl ohne Anmeldung.
        writeLocalDraft(revisionRef.current);
        window.location.assign(prepayHref);
        return;
      }
      // Login zuerst: Entwurf sichern, dann Paketwahl. Kein Absenden, keine Erstellung.
      setPending(true);
      setFinalSaveFailed(false);
      // Pause autosave and its retry timer: only the final save sends PUTs now.
      autosave.stop();
      await autosave.idle();
      let finalSaved = false;
      try {
        // Only redirect once the server confirmed the draft: after payment the
        // draft is taken over from the server (lib/prepay-draft.ts, no_draft).
        let saved = await postServerDraft(revisionRef.current, false, undefined, FINAL_SAVE_RETRIES);
        // A 409 series already retried inside postServerDraft. Do not start a second tight series.
        if (!saved && !saveBlockedRef.current && !conflictGaveUpRef.current) {
          saved = await postServerDraft(revisionRef.current, false, undefined, FINAL_SAVE_RETRIES);
        }
        if (!prepayRedirectAllowed(saved, saveBlockedRef.current)) {
          if (!saveBlockedRef.current) {
            setFinalSaveFailed(true);
            setError(FINAL_SAVE_FAILED_MESSAGE);
          }
          setPending(false);
          return;
        }
        const target = new URLSearchParams({ draftKey });
        if (entityId.trim()) target.set("entity_id", entityId.trim());
        finalSaved = true;
        window.location.href = new URL(`${prepayHref}${prepayHref.includes("?") ? "&" : "?"}${target.toString()}`, window.location.origin).toString();
      } catch {
        setFinalSaveFailed(true);
        setError(FINAL_SAVE_FAILED_MESSAGE);
        setPending(false);
      } finally {
        if (shouldResumeAutosave(finalSaved)) autosave.resume();
      }
      return;
    }
    if (guestModeRef.current) return;
    setPending(true);
    submittingRef.current = true;
    autosave.stop();
    let submitted = false;
    const completionDate = berlinTodayIso();
    const completedAnswers = applyDateSinceAtCompletion(answers, completionDate);
    const completedFrom =
      change.validFrom.trim() || (change.validFromCleared ? "" : completionDate);
    const payload = {
      sessionId: session.stripeSessionId,
      email: session.email,
      company: session.company,
      answers: completedAnswers,
      documentId: sourceDocumentId,
      areaFromDocumentId: areaBaseDocumentId,
      entityId: entityId.trim() || undefined,
      validFrom: completedFrom,
      validTo: change.validTo,
      changeSummary: change.changeSummary,
      changedBy: change.changedBy,
      validFromCleared: Boolean(change.validFromCleared),
      validFromPastConfirmed: Boolean(change.validFromPastConfirmed),
    };
    const payloadKey = JSON.stringify(payload);
    if (submitIdRef.current?.payload !== payloadKey) {
      submitIdRef.current = { id: newClientId(), payload: payloadKey };
    }
    try {
      const response = await fetchRetrying503(
        "/api/intake",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...payload,
            submitId: submitIdRef.current.id,
            formId,
            draftKey: draftKey || undefined,
          }),
        },
        { backoff: true },
      );
      let data: {
        error?: string;
        questionId?: string;
        fieldKey?: string;
        code?: string;
        store?: string;
        documentId?: string;
        loginMail?: string;
      } = {};
      try {
        const text = await response.text();
        if (text.trim()) {
          data = JSON.parse(text) as typeof data;
        }
      } catch {
        data = {};
      }
      if (!response.ok) {
        if (response.status === 401) setNeedsLogin(true);
        if (data.questionId) {
          const found = firstFreitextIssue(answers);
          if (found) {
            setShowGaps(true);
            goToStep(found.step, "replace");
            setScrollIssue(found.issue);
            setScrollTick((tick) => tick + 1);
          }
        }
        setGrundModulLink(data.code === "nicht_relevant_grund");
        setError(data.error || (response.status === 503 ? SHEETS_RETRY_MESSAGE : "Speichern fehlgeschlagen."));
        return;
      }
      if (!data.store || !data.documentId) {
        setError(data.error || "Speichern fehlgeschlagen.");
        return;
      }
      submitted = true;
      clearDraft();
      const params = new URLSearchParams({ document_id: data.documentId });
      if (session.stripeSessionId) params.set("session_id", session.stripeSessionId);
      const anmeldung = anmeldungParam(data.loginMail);
      if (anmeldung) params.set("anmeldung", anmeldung);
      router.push(`/success?${params}`);
    } catch {
      setError("Netzwerkfehler. Bitte erneut versuchen.");
    } finally {
      if (!submitted) {
        // Not stored: the form stays editable and saving goes on.
        submittingRef.current = false;
        autosave.resume();
        autosave.request();
        setPending(false);
      }
    }
  }

  // L2-1: „Angaben prüfen“ zeigt die Stammdaten der Firma, wie Dashboard und PDF.
  const summary = useMemo(
    () => [
      ...intakeSummary(mitFirmenStammdaten(answers, liveFacts)),
      // P2: Begründung zu „Nicht relevant“ nur anzeigen.
      ...nichtRelevantBegruendungZeilen(answers),
    ],
    [answers, liveFacts],
  );
  const openItems = useMemo(() => (step === INTAKE_STEPS.length ? reviewOpenItems(answers) : []), [answers, step]);
  const openItemsSummary = useMemo(() => (step === INTAKE_STEPS.length ? openItemsProgress(answers) : null), [answers, step]);
  const offeneVorschlaege = useMemo(() => (step === INTAKE_STEPS.length ? vorschlagSperre(answers) : null), [answers, step]);
  const [jumpQuestion, setJumpQuestion] = useState("");
  const [modulSaving, setModulSaving] = useState(false);
  const [modulGespeichert, setModulGespeichert] = useState(false);
  function openItem(item: ReviewOpenItem) {
    setError("");
    setShowGaps(false);
    setNotice("");
    setJumpQuestion(item.kind === "spaeter" ? "" : item.id);
    goToStep(item.stepIndex);
  }
  useEffect(() => {
    if (!jumpQuestion || step === INTAKE_STEPS.length) return;
    const node = document.getElementById(`angabe-${jumpQuestion}`);
    if (node) {
      node.scrollIntoView({ behavior: "smooth", block: "center" });
      node.setAttribute("tabindex", "-1");
      node.focus({ preventScroll: true });
    }
    setJumpQuestion("");
  }, [jumpQuestion, step]);
  const onOverview = CATALOG_STEPS[step]?.id === MODUL_UEBERSICHT_STEP_ID;
  // GB-75 (Philip 16.12.): unbezahlter Weg vor der Zahlung (/fragebogen, mit prepayHref).
  // Keine Übersicht und kein Link auf step-MO; „Zurück“ zum vorigen Abschnitt; am letzten Schritt vor der Zahlung
  // führt der Hauptknopf zur bestehenden Paketwahl. Bezahlte Wege (ohne prepayHref) bleiben unverändert.
  const unpaidPrepay = Boolean(prepayHref);
  // Die Paketwahl der Kachel steht in prepayHref (/fragebogen setzt ?paket=mitglied nur bei dieser Wahl).
  const einstiegWeiterLabel = einstiegPaketVorausgewaehlt(prepayHref.includes("?") ? prepayHref.slice(prepayHref.indexOf("?")) : "")
    ? EINSTIEG_WEITER_ZAHLUNG
    : EINSTIEG_WEITER_PAKETAUSWAHL;
  /** Letzter Schritt vor der Zahlung: danach käme nur noch die Abschlussseite. */
  // Fragebogen-Modul (Philip 14.12.): Fußzeile nur „Zurück zur Übersicht“ und „Speichern“.
  const onModulStep = Boolean(
    !onOverview && CATALOG_STEPS[step]?.when?.modul?.[0] && CATALOG_STEPS[step]?.id.startsWith("step-M"),
  );

  // Unterseiten desselben Moduls (z. B. Modul 1): Seitenleiste oben.
  const modulSeiten = onModulStep
    ? CATALOG_STEPS.map((item, index) => ({ item, index }))
        .filter(({ item }) => item.when?.modul?.[0] === CATALOG_STEPS[step]?.when?.modul?.[0])
        .map(({ index }) => index)
    : [];
  // GB-75 Umbau (CoS 16.12.): unbezahlt nur Modul 1, danach Zahlung; der Rest folgt im Konto.
  const einstiegM01Seiten = CATALOG_STEPS.map((item, index) => ({ item, index }))
    .filter(({ item }) => istM01Schritt(item.id))
    .map(({ index }) => index);
  const einstiegAufM01 = istM01Schritt(CATALOG_STEPS[step]?.id);
  const einstiegErsteM01 = einstiegM01Seiten[0];
  const einstiegLetzteM01 = einstiegM01Seiten[einstiegM01Seiten.length - 1];
  /** Letzte Seite von Modul 1: dort fuehrt der Hauptknopf zur Paketwahl. */
  const einstiegLetzterSchritt = unpaidPrepay && einstiegAufM01 && step === einstiegLetzteM01;
  const einstiegUmleiten = unpaidPrepay && einstiegUmleitungAufM01(CATALOG_STEPS[step]?.id);
  useEffect(() => {
    if (!einstiegUmleiten || einstiegErsteM01 === undefined) return;
    goToStep(einstiegErsteM01, "replace");
  }, [einstiegUmleiten, einstiegErsteM01, goToStep]);

  /** Seitenwechsel wie bisher „Weiter“/„Zurück“: nur Schrittwechsel, gleiche Speicherlogik. */
  function geheZuModulSeite(target: number | undefined) {
    if (target === undefined || target === step || !modulSeiten.includes(target)) return;
    setError("");
    setShowGaps(false);
    setNotice("");
    goToStep(target);
  }

  /**
   * Speichern aus der Modul-Fußzeile. Vorschau: nichts. Ohne Eingabe: kein PUT
   * (wie #448). Gast: nur der lokale Entwurf. Sonst derselbe Weg wie das Autosave.
   */
  async function saveModul(): Promise<boolean> {
    if (previewReadOnlyRef.current) return true;
    await autosave.idle();
    if (!userInputRef.current) return true;
    if (!guestMayTransferAnswers(guestModeRef.current)) {
      writeLocalDraft(revisionRef.current);
      return true;
    }
    return postServerDraft(revisionRef.current);
  }

  async function modulSpeichern() {
    if (previewReadOnly || modulSaving) return;
    setError("");
    setModulSaving(true);
    const ok = await saveModul();
    setModulSaving(false);
    if (!ok) {
      setError("Speichern fehlgeschlagen. Bitte versuchen Sie es erneut.");
      return;
    }
    setModulGespeichert(true);
    window.setTimeout(() => setModulGespeichert(false), 2500);
  }

  async function modulZurUebersicht() {
    if (modulSaving) return;
    setError("");
    setShowGaps(false);
    setNotice("");
    if (guestMode) {
      // Gast ohne Konto: die Modulübersicht im Fragebogen.
      openModules();
      return;
    }
    if (!previewReadOnly) {
      setModulSaving(true);
      const ok = await saveModul();
      setModulSaving(false);
      if (!ok) {
        setError("Speichern fehlgeschlagen. Bitte versuchen Sie es erneut.");
        return;
      }
    }
    window.location.assign("/account");
  }
  const showModuleLink = isGesamt(answers) && !onOverview && step <= INTAKE_STEPS.length;

  function openModules() {
    setOverviewReturn(step);
    const index = CATALOG_STEPS.findIndex((item) => item.id === MODUL_UEBERSICHT_STEP_ID);
    if (index >= 0) goToStep(index);
  }

  function leaveOverview() {
    const back = overviewReturn;
    setOverviewReturn(null);
    if (back != null && CATALOG_STEPS[back]?.id !== MODUL_UEBERSICHT_STEP_ID) {
      goToStep(back);
      return;
    }
    const betriebsCheck = CATALOG_STEPS.findIndex((item) => item.id === BETRIEBS_CHECK_STEP_ID);
    goToStep(nextApplicableStep(betriebsCheck, answers));
  }

  if (draftFormHidden(loadState)) return <DraftLoadNotice failed={loadState === "failed"} />;

  return (
    <>
      {step < INTAKE_STEPS.length + 1 && !unpaidPrepay && <IntakeProgress step={step} answers={answers} />}

      {userEdited &&
      draftSavedLineVisible({
        confirmed: serverSaved,
        failures: saveFailures,
        finalSaveFailed,
      }) ? (
        <p className="save-stand save-stand-klein" role="status" data-save-stand>
          Gespeichert
        </p>
      ) : null}

      {showModuleLink && !unpaidPrepay ? (
        <p className="hint">
          {guestMode ? (
            <button type="button" className="btn linkish" onClick={openModules}>
              Zur Modulübersicht
            </button>
          ) : (
            <a className="btn linkish" href="/account" data-zurueck-uebersicht>
              Zurück zur Übersicht
            </a>
          )}
        </p>
      ) : null}

      {stripeTestMode ? (
        session.stub && step <= INTAKE_STEPS.length && !isEdit ? (
          <p className="banner">
            Test ohne Zahlung. Die Angaben werden gespeichert, sobald Sie
            absenden.
          </p>
        ) : null
      ) : null}

      {isEdit && step <= INTAKE_STEPS.length && (
        <p className="banner">
          Sie bearbeiten die Angaben
          {companyLabel ? ` für ${companyLabel}` : ""}. Beim Absenden entsteht
          Version {nextVersionLabel} — bisherige PDFs bleiben downloadbar.
        </p>
      )}

      {isNewArea && isGesamt(answers) && step <= INTAKE_STEPS.length && (
        <p className="banner">
          Neues Gesamtdokument{companyLabel ? ` für ${companyLabel}` : ""}. Angaben aus Ihren
          bisherigen Bereichs-Dokumentationen sind übernommen und den Modulen zugeordnet. Bitte
          prüfen. Die bisherigen Bereichs-Dokumentationen bleiben im Konto lesbar. Es entsteht keine
          neue Bestellung.
        </p>
      )}

      {isNewArea && !isGesamt(answers) && step <= INTAKE_STEPS.length && (
        <p className="banner">
          Neuer Bereich {bereichLabel(bereichIdOf(answers))}
          {companyLabel ? ` für ${companyLabel}` : ""}. Der allgemeine Teil (Unternehmen,
          Systeme, Ablage, Berechtigungen, Kontrollen) ist aus der letzten Fassung vorbelegt.
          Bitte prüfen. Alle Bereiche sind im Preis enthalten, es entsteht keine neue Bestellung.
        </p>
      )}

      {guestMode ? (
        <p className="banner" role="status">
          {GUEST_DEVICE_NOTICE}
        </p>
      ) : null}

      {guestMode && guestSavePromptVisible(step, answers) ? (
        <LoginForm
          next={guestQuestionnaireLoginNext(step)}
          emailHint={GUEST_SAVE_HINT}
          emailNotice={PLAN_OFFER_OBJECTION_NOTICE}
        />
      ) : null}


      {guestMode && draftRestored ? (
        <div className="banner" role="status">
          <p style={{ margin: 0 }}>Ihr Entwurf wurde wiederhergestellt.</p>
          <div className="actions" style={{ marginTop: 8 }}>
            <button type="button" className="btn ghost" onClick={beginFresh}>
              Neu beginnen
            </button>
          </div>
        </div>
      ) : null}

      {notice ? <p className="banner ok">{notice}</p> : null}
      {savingLabelVisible({ saving, pending, failures: saveFailures }) ? (
        <p className="hint" role="status">
          {SAVE_PENDING_LABEL}
        </p>
      ) : null}
      {autosaveHintVisible({ failures: saveFailures, finalSaveFailed }) ? (
        <p className="hint" role="status">
          {SERVER_SAVE_FAILED_HINT}
        </p>
      ) : null}

      {step < INTAKE_STEPS.length && (
        <>
          {step === firstStep && showFirmSelect && (
            <div className="card" style={{ marginBottom: 16 }}>
              <FirmaSelect
                entities={entities}
                value={entityId}
                onChange={chooseEntity}
                required
                invalid={firmMissing}
              />
            </div>
          )}
          {step === firstStep && !isGesamt(answers) && (
            <div className="card" style={{ marginBottom: 16 }}>
              <BereichSelect
                value={bereichIdOf(answers)}
                locked={isEdit}
                existing={existingBereiche}
                onChange={(bereich) => {
                  userInputRef.current = true;
                  setAnswers((current) => ({ ...current, bereich }));
                }}
              />
            </div>
          )}
          <ModulSeitenLeiste seiten={modulSeiten} aktuell={step} onSeite={geheZuModulSeite} />
          <AnkerSprung aktiv={step} />
          <IntakeQuestionnaire
            step={step}
            answers={answers}
            onChange={(next) => {
              setUserEdited(true);
              setAnswers(next);
              userInputRef.current = true;
            }}
            sessionId={session.stripeSessionId}
            documentId={sourceDocumentId || areaBaseDocumentId || ""}
            focusModulId={focusModulId}
            issues={stepIssues}
            scrollTick={scrollTick}
            scrollIssue={scrollIssue}
            firm={liveFacts}
            uploadsDisabled={guestMode}
          />
        </>
      )}

      {step === INTAKE_STEPS.length && (
        <section>
          <p className="step-label">{INTAKE_REVIEW.stepLabel}</p>
          <IntakeStepHeading>{INTAKE_REVIEW.title}</IntakeStepHeading>
          {offeneVorschlaege ? (
            <p className="banner warn" role="status" data-vorschlag-sperre>
              {offeneVorschlaege.text} Mit „Alle Vorschläge übernehmen“ im jeweiligen Modul bestätigen Sie sie auf einmal.
            </p>
          ) : null}
          <IntakeOffenePunkte items={openItems} progress={openItemsSummary} onOpen={openItem} />
          <div className="card">
            <dl className="summary">
              {summary.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <VersionChangeFields
              value={change}
              onChange={(next) => {
                userInputRef.current = true;
                setChange(next);
              }}
              summaryRequired={isEdit}
              idPrefix="intake-version"
            />
            <p className="disclaimer">
              Kein Steuerberatungsersatz. Die erzeugte Dokumentation ist ein
              Entwurf aus Ihren Angaben — keine Freigabe und keine
              individuelle Steuer- oder Rechtsberatung. Eine Abstimmung mit
              dem Steuerberater ist optional und nur im Rahmen eines
              gesonderten Auftrags.
            </p>
          </div>
        </section>
      )}

      {firmMissing ? <p className="error">Bitte eine Firma wählen.</p> : null}
      {stepIssues.length ? <StepError issues={stepIssues} /> : null}
      {!firmMissing && !stepIssues.length && visibleError ? (
        <p className="error">
          {visibleError}
          {needsLogin && loginHref ? (
            <>
              {" "}
              <Link href={loginHref}>Zur Anmeldung</Link>
            </>
          ) : null}
          {grundModulLink && !unpaidPrepay ? (
            <>
              {" "}
              <button
                type="button"
                className="btn ghost btn-sm"
                data-nicht-relevant-grund-link
                onClick={() => {
                  const index = CATALOG_STEPS.findIndex((item) => item.id === MODUL_UEBERSICHT_STEP_ID);
                  if (index >= 0) goToStep(index);
                }}
              >
                Zur Modulübersicht
              </button>
            </>
          ) : null}
        </p>
      ) : null}
      {finalSaveFailed && !pending && !firmMissing && !stepIssues.length ? (
        <div className="actions" style={{ marginTop: 8 }}>
          <button type="button" className="btn" onClick={submit}>
            Erneut versuchen
          </button>
        </div>
      ) : null}

      {step === INTAKE_STEPS.length && pending && !prepayHref ? (
        <div className="banner" role="status" aria-live="polite" data-pdf-generating="true" style={{ marginTop: 14 }}>
          <strong>{PDF_ERSTELLEN_PENDING_LABEL}</strong>{" "}
          {PDF_ERSTELLEN_STATUS_TEXT}
        </div>
      ) : null}

      {step < INTAKE_STEPS.length + 1 && (
        <div className="actions intake-actions" style={{ marginTop: 18 }}>
          {onOverview ? (
            <button
              type="button"
              className="btn"
              onClick={() => {
                if (!validate(step)) return;
                setError("");
                setShowGaps(false);
                leaveOverview();
              }}
            >
              Weiter im Fragebogen
            </button>
          ) : null}
          {unpaidPrepay && einstiegAufM01 ? (
            <>
              {step > einstiegErsteM01 ? (
                <button
                  type="button"
                  className="btn ghost"
                  data-einstieg-footer="zurueck"
                  onClick={() => {
                    setError("");
                    setShowGaps(false);
                    setNotice("");
                    goBackStep();
                  }}
                >
                  Zurück
                </button>
              ) : null}
              {einstiegLetzterSchritt ? (
                <button
                  type="button"
                  className="btn"
                  data-einstieg-footer="paketwahl"
                  onClick={submit}
                  disabled={pending || Boolean(offeneVorschlaege)}
                >
                  {pending ? SAVE_PENDING_LABEL : einstiegWeiterLabel}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn"
                  data-einstieg-footer="weiter"
                  onClick={() => {
                    if (!validate(step)) return;
                    setError("");
                    setShowGaps(false);
                    setNotice("");
                    goToStep(einstiegM01Seiten[einstiegM01Seiten.indexOf(step) + 1] ?? nextApplicableStep(step, answers));
                  }}
                >
                  Weiter
                </button>
              )}
            </>
          ) : null}
          {onModulStep && !unpaidPrepay ? (
            <>
              <button
                type="button"
                className="btn ghost"
                data-modul-footer="uebersicht"
                disabled={modulSaving}
                onClick={() => void modulZurUebersicht()}
              >
                {MODUL_FOOTER_UEBERSICHT}
              </button>
              <button
                type="button"
                className="btn"
                data-modul-footer="speichern"
                disabled={previewReadOnly || modulSaving}
                onClick={() => void modulSpeichern()}
              >
                {MODUL_FOOTER_SPEICHERN}
              </button>
              {modulGespeichert ? (
                <span className="save-stand save-stand-klein" role="status" data-modul-gespeichert>
                  {MODUL_FOOTER_GESPEICHERT}
                </span>
              ) : null}
              {previewReadOnly ? <span className="hint">{MODUL_FOOTER_VORSCHAU}</span> : null}
            </>
          ) : null}
          {!onOverview && !onModulStep && step > firstStep && (
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                setError("");
                setShowGaps(false);
                setNotice("");
                goBackStep();
              }}
            >
              Zurück
            </button>
          )}
          {!onOverview && !onModulStep && step < INTAKE_STEPS.length && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                if (!validate(step)) return;
                const target = nextApplicableStep(step, answers);
                setNotice(
                  paperStepSkipped(step, target, answers)
                    ? "Kein Papierweg — Scan-Fragen übersprungen."
                    : "",
                );
                goToStep(target);
              }}
            >
              {step === INTAKE_STEPS.length - 1 ? "Zur Übersicht" : "Weiter"}
            </button>
          )}
          {step === INTAKE_STEPS.length && (
            <button type="button" className="btn" onClick={submit} disabled={pending || Boolean(offeneVorschlaege)}>
              {pending
                ? prepayHref
                  ? SAVE_PENDING_LABEL
                  : PDF_ERSTELLEN_PENDING_LABEL
                : isEdit
                  ? "Neue Version erzeugen"
                  : prepayHref
                    ? einstiegWeiterLabel
                    : PDF_ERSTELLEN_LABEL}
            </button>
          )}
        </div>
      )}
    </>
  );

}
