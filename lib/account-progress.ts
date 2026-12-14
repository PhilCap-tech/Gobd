import { betriebsCheckNeinKeys, ersterModulSchrittId } from "@/lib/betriebs-check-nein";
/**
 * Fortschritt eines offenen Fragebogen-Entwurfs für das Konto.
 * Gerechnet aus dem gespeicherten Entwurf, ohne ihn zu schreiben.
 */
import {
  BETRIEBS_CHECK_STEP_ID,
  CATALOG_STEPS,
  MODUL_UEBERSICHT_STEP_ID,
  catalogQuestionApplies,
  catalogState,
  catalogStepApplies,
  type CatalogQuestion,
  type CatalogStep,
} from "@/lib/intake-catalog";
import type { IntakeDraft } from "@/lib/intake-draft-shared";
import { MODULE } from "@/lib/module/katalog";
import {
  betriebsCheckVollstaendig,
  effectiveModulStatus,
  ensureGesamt,
  isGesamt,
} from "@/lib/module/status";
import {
  isUndeliveredDraft,
  openDraftContinuePath,
  openDraftIsBereich,
  type OpenDraftContinueOptions,
} from "@/lib/open-drafts";
import { buildDashboard, dashSummary, nurVorbelegt, type DashFirm } from "@/lib/account-dashboard";
import { modulStepId, openModulSprung, ruhenderModulStatus } from "@/lib/modul-sprung";
import { suggestionCountsAsAnswered } from "@/lib/modul-verstaendnis";
import { emptyAnswers, type IntakeAnswers } from "@/lib/types";

const ANSWERED = new Set(["bestaetigt", "geplant", "unbekannt", "nicht_zutreffend"]);

export type AccountDraftProgress = {
  done: number;
  total: number;
  openPoints: number;
  /** Erster Schritt mit einer Frage ohne Stand. Leer, wenn keine Lücke offen ist. */
  stepId: string;
  /** Gesetztes Modul, wenn die Lücke ein auf „später“ gesetztes Modul ist. */
  modulId: string;
  /** Gesamtdokument: „12 von 24 Bereichen begonnen, 0 abgeschlossen“ (wie die Konto-Übersicht). */
  summary: string;
  /** Leer bei 0. */
  openPointsText: string;
};

export function accountProgressSummary(done: number, total: number): string {
  return `${done} von ${total} Modulen erledigt`;
}

export function accountOpenPointsText(count: number): string {
  if (count <= 0) return "";
  if (count === 1) return "1 offener Punkt";
  return `${count} offene Punkte`;
}

function statusOf(answers: IntakeAnswers, id: string): string {
  const status = answers.katalog?.[id]?.status;
  return typeof status === "string" ? status : "";
}

function moduleStatus(answers: IntakeAnswers, modulId: string): string {
  const stored = answers.module?.status?.[modulId] as { status?: string } | undefined;
  // Ein gespeicherter Stand „nicht_zutreffend“ schließt das Modul aus,
  // auch wenn die heutige Ableitung diesen Wert noch verwirft.
  if (stored?.status === "nicht_zutreffend") return stored.status;
  return effectiveModulStatus(answers, modulId).status;
}

function withoutModule(answers: IntakeAnswers): IntakeAnswers {
  if (!answers.module) return answers;
  const next: IntakeAnswers = { ...answers };
  delete next.module;
  return next;
}

function moduleSteps(modulId: string): CatalogStep[] {
  return CATALOG_STEPS.filter((step) => step.when?.modul?.includes(modulId));
}

function visibleQuestions(step: CatalogStep, answers: IntakeAnswers): CatalogQuestion[] {
  return step.questions.filter((question) => catalogQuestionApplies(question, answers));
}

function pack(
  done: number,
  total: number,
  openPoints: number,
  stepId: string,
  modulId: string,
  summary = accountProgressSummary(done, total),
): AccountDraftProgress {
  return {
    done,
    total,
    openPoints,
    stepId,
    modulId,
    summary,
    openPointsText: accountOpenPointsText(openPoints),
  };
}

/**
 * Gesamtdokument: ein Modul zählt, wenn es für diesen Betrieb gilt.
 * „nicht vorhanden“ und „nicht zutreffend“ zählen nicht. Ein Modul, dessen
 * Fragen alle „nicht zutreffend“ sind, zählt nicht. „Später“ zählt und ist
 * nicht erledigt. „Bestehende Dokumentation“ ist erledigt.
 * „Muss ich klären“ (unbekannt) ist beantwortet und ein offener Punkt.
 */
function gesamtProgress(answers: IntakeAnswers, firm?: DashFirm | null): AccountDraftProgress {
  const state = catalogState(answers);
  let done = 0;
  let total = 0;
  let openPoints = 0;
  const seenOpen = new Set<string>();
  let questionGap = "";
  let laterModul = "";
  const checkOpen =
    catalogStepApplies(
      CATALOG_STEPS.find((step) => step.id === BETRIEBS_CHECK_STEP_ID) ?? CATALOG_STEPS[0],
      answers,
    ) && !betriebsCheckVollstaendig(answers);

  for (const modul of MODULE) {
    const status = moduleStatus(answers, modul.id);
    if (status === "nicht_vorhanden" || status === "nicht_zutreffend") continue;
    if (status === "offen") {
      total += 1;
      if (!laterModul) laterModul = modul.id;
      continue;
    }
    if (status === "extern" || status === "nicht_relevant") {
      // Bestehende Dokumentation und „Nicht relevant“ zählen als erledigt.
      total += 1;
      done += 1;
      continue;
    }
    if (status !== "tool") continue;

    const steps = moduleSteps(modul.id);
    const visible: Array<{ stepId: string; question: CatalogQuestion }> = [];
    const seen = new Set<string>();
    for (const step of steps) {
      for (const question of visibleQuestions(step, answers)) {
        if (seen.has(question.id)) continue;
        seen.add(question.id);
        visible.push({ stepId: step.id, question });
      }
    }
    const counted = visible.filter((item) => statusOf(answers, item.question.id) !== "nicht_zutreffend");
    if (visible.length === 0 || counted.length === 0) continue;

    total += 1;
    let moduleDone = true;
    for (const item of counted) {
      const value = state[item.question.id]?.status ?? "";
      if (value === "unbekannt" && !seenOpen.has(item.question.id)) {
        seenOpen.add(item.question.id);
        openPoints += 1;
      }
      if (!ANSWERED.has(value)) {
        moduleDone = false;
        if (!questionGap) questionGap = item.stepId;
      }
    }
    if (moduleDone) done += 1;
  }

  const stepId = checkOpen ? BETRIEBS_CHECK_STEP_ID : questionGap || (laterModul ? MODUL_UEBERSICHT_STEP_ID : "");
  const modulId = !checkOpen && !questionGap ? laterModul : "";
  // Gleiche Zählquelle wie die Übersicht oben auf /account: buildDashboard mit denselben Firmenangaben.
  const board = buildDashboard(answers, { hrefFor: () => "", firm });
  return pack(done, total, openPoints, stepId, modulId, dashSummary(board.metrics));
}

/** Bereichsentwurf: nur die Schritte dieses Bereichs, nicht die 24 Module. */
function bereichProgress(answers: IntakeAnswers): AccountDraftProgress {
  const scoped = withoutModule(answers);
  const state = catalogState(scoped);
  let done = 0;
  let total = 0;
  let openPoints = 0;
  const seenOpen = new Set<string>();
  let questionGap = "";

  for (const step of CATALOG_STEPS) {
    if (step.id === MODUL_UEBERSICHT_STEP_ID || step.id === BETRIEBS_CHECK_STEP_ID) continue;
    if (!catalogStepApplies(step, scoped)) continue;
    const seen = new Set<string>();
    const visible = visibleQuestions(step, scoped).filter((question) => {
      if (seen.has(question.id)) return false;
      seen.add(question.id);
      return true;
    });
    const counted = visible.filter((question) => state[question.id]?.status !== "nicht_zutreffend");
    if (visible.length === 0 || counted.length === 0) continue;
    total += 1;
    let stepDone = true;
    for (const question of counted) {
      const value = state[question.id]?.status ?? "";
      if (value === "unbekannt" && !seenOpen.has(question.id)) {
        seenOpen.add(question.id);
        openPoints += 1;
      }
      if (!ANSWERED.has(value)) {
        stepDone = false;
        if (!questionGap) questionGap = step.id;
      }
    }
    if (stepDone) done += 1;
  }
  return pack(done, total, openPoints, questionGap, "");
}

export function accountDraftProgress(
  answers: IntakeAnswers,
  scope: "gesamt" | "bereich",
  firm?: DashFirm | null,
): AccountDraftProgress {
  return scope === "bereich" ? bereichProgress(answers) : gesamtProgress(answers, firm);
}

export function accountDraftProgressFromDraft(
  draft: Pick<IntakeDraft, "draftKey" | "answers">,
  firm?: DashFirm | null,
): AccountDraftProgress {
  const raw = draft.answers && typeof draft.answers === "object" ? draft.answers : emptyAnswers();
  if (openDraftIsBereich(draft)) return bereichProgress(raw);
  return gesamtProgress(isGesamt(raw) ? raw : ensureGesamt(raw), firm);
}

/**
 * Block nur bei einem offenen, nicht abgesendeten Entwurf.
 * Ein abgeschicktes Dokument und ein fehlender Entwurf liefern null.
 */
export function accountDraftProgressVisible(
  draft: Pick<IntakeDraft, "draftKey" | "answers" | "documentId" | "stripeSessionId"> | null | undefined,
  delivered: readonly { documentId?: string; stripeSessionId?: string }[],
): AccountDraftProgress | null {
  if (!draft?.draftKey?.trim()) return null;
  if (!isUndeliveredDraft(draft, delivered)) return null;
  return accountDraftProgressFromDraft(draft);
}

/** „Weiter ausfüllen“ auf die erste Lücke. Der Entwurfsschlüssel bleibt unverändert. */
export function accountDraftContinueHref(
  draft: Pick<IntakeDraft, "draftKey" | "answers" | "documentId" | "stripeSessionId" | "entityId">,
  options?: OpenDraftContinueOptions,
): string {
  const progress = accountDraftProgressFromDraft(draft);
  const base = openDraftContinuePath(draft, options);
  if (!progress.stepId) return base;
  const url = new URL(base, "http://local.invalid");
  url.searchParams.set("schritt", progress.stepId);
  if (progress.modulId) url.searchParams.set("modul", progress.modulId);
  const query = url.searchParams.toString();
  return query ? `${url.pathname}?${query}` : url.pathname;
}

/**
 * „Weiter ausfüllen“ in einem Modul: Schritt der zuletzt beantworteten Frage,
 * solange dort noch eine Frage offen ist; sonst der Schritt der ersten offenen
 * Frage danach, sonst der ersten offenen Frage überhaupt. Ohne jede Antwort
 * (oder wenn alles beantwortet ist) der erste Schritt des Moduls. Leer, wenn
 * für den Betrieb kein Schritt des Moduls gilt. „Zuletzt bearbeitet“ je Frage
 * wird nicht gespeichert; die letzte beantwortete Frage in Fragebogen-Reihenfolge
 * ist der Stand, an dem man aufgehört hat.
 */
export function moduleResumeStepId(
  answers: IntakeAnswers,
  modulId: string,
  /** Firmendaten: unveränderte Vorbelegung (Firmenname, Standort) zählt nicht als beantwortet. */
  firm?: DashFirm | null,
): string {
  const state = catalogState(answers);
  const rows = moduleSteps(modulId)
    .filter((step) => catalogStepApplies(step, answers))
    .flatMap((step) =>
      visibleQuestions(step, answers).map((question) => ({
        stepId: step.id,
        answered:
          suggestionCountsAsAnswered(
            state[question.id],
            question.fields.map((field) => field.key),
          ) && !(firm && nurVorbelegt(answers, question.id, firm)),
      })),
    );
  if (rows.length === 0) return "";
  let last = -1;
  rows.forEach((row, index) => {
    if (row.answered) last = index;
  });
  if (last < 0) return rows[0].stepId;
  const lastStep = rows[last].stepId;
  if (rows.some((row) => row.stepId === lastStep && !row.answered)) return lastStep;
  const after = rows.slice(last + 1).find((row) => !row.answered);
  if (after) return after.stepId;
  const any = rows.find((row) => !row.answered);
  return any ? any.stepId : rows[0].stepId;
}

/**
 * Erste offene Frage eines Moduls: Schritt der ersten sichtbaren Frage ohne
 * Antwort. Alles beantwortet: der erste Schritt des Moduls. Leer, wenn für den
 * Betrieb kein Schritt des Moduls gilt.
 */
export function moduleFirstOpenStepId(answers: IntakeAnswers, modulId: string): string {
  const state = catalogState(answers);
  const rows = moduleSteps(modulId)
    .filter((step) => catalogStepApplies(step, answers))
    .flatMap((step) =>
      visibleQuestions(step, answers).map((question) => ({
        stepId: step.id,
        answered: suggestionCountsAsAnswered(
          state[question.id],
          question.fields.map((field) => field.key),
        ),
      })),
    );
  if (rows.length === 0) return "";
  return (rows.find((row) => !row.answered) ?? rows[0]).stepId;
}

/** Gleicher Link wie `href`, aber auf den Schritt `stepId` (leer: unverändert). */
export function hrefWithStep(href: string, stepId: string): string {
  if (!href || !stepId) return href;
  const url = new URL(href, "http://local.invalid");
  url.searchParams.set("schritt", stepId);
  url.searchParams.delete("modul");
  return `${url.pathname}?${url.searchParams.toString()}`;
}

/**
 * Ziel eines „Beginnen“/„Weiter ausfüllen“: die Stelle, an der es im Modul weitergeht.
 * Steht das Modul auf „Später“, gilt der Stand nach dem Öffnen (Status „Im Tool beschreiben“,
 * siehe lib/modul-sprung). „Nicht vorhanden“ und „Nicht relevant“ öffnen das Modul mit Hinweis,
 * ohne den Status zu ändern. Bestehende Dokumentation wird angesehen, nicht umgestellt:
 * leer = Modulübersicht mit dem Modul markiert.
 */
export function moduleOpenStepId(answers: IntakeAnswers, modulId: string, firm?: DashFirm | null): string {
  const ruht = ruhenderModulStatus(answers, modulId);
  if (ruht === "extern") return "";
  // „Nicht vorhanden“ und „Nicht relevant“: das Modul öffnet mit Hinweis, der Status bleibt.
  if (ruht) return modulStepId(modulId);
  const opened = openModulSprung(answers, undefined, modulId).answers;
  return moduleResumeStepId(opened, modulId, firm) || modulStepId(modulId);
}

/**
 * Konto-Übersicht: Link in ein Modul dieses Entwurfs. Schritt, an dem Sie
 * aufgehört haben (siehe moduleResumeStepId); sonst die Modul-Übersicht mit dem
 * Modul markiert.
 */
export function accountDraftModuleHref(
  draft: Pick<IntakeDraft, "draftKey" | "answers" | "documentId" | "stripeSessionId" | "entityId">,
  modulId: string,
  options?: OpenDraftContinueOptions,
  firm?: DashFirm | null,
): string {
  const raw = draft.answers && typeof draft.answers === "object" ? draft.answers : emptyAnswers();
  const answers = isGesamt(raw) ? raw : ensureGesamt(raw);
  const stepId = moduleOpenStepId(answers, modulId, firm);
  const url = new URL(openDraftContinuePath(draft, options), "http://local.invalid");
  const neinSchritt = !stepId && betriebsCheckNeinKeys(answers, modulId).length > 0 ? ersterModulSchrittId(modulId) : "";
  if (stepId) {
    url.searchParams.set("schritt", stepId);
  } else if (neinSchritt) {
    // Wegen „Nein“ im Betriebs-Check ausgeblendet: das Modul selbst öffnen, dort steht der Hinweis.
    url.searchParams.set("schritt", neinSchritt);
  } else {
    url.searchParams.set("schritt", MODUL_UEBERSICHT_STEP_ID);
    url.searchParams.set("modul", modulId);
  }
  return `${url.pathname}?${url.searchParams.toString()}`;
}
