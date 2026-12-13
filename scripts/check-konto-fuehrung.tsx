/**
 * Konto-Führung (Kundenreise 13.12.2026): S1 Einladen vor der Buchung erklärt den
 * Grund und zeigt den Weg zur Buchung, S2 „Weiter ausfüllen“ springt an die Stelle,
 * an der es weitergeht, S3 „zuletzt bearbeitet“ nur bei bearbeiteten Modulen mit
 * der Zeit des letzten Speicherns, Mitwirkende ohne „(0)“. Synthetische Daten, kein Netz.
 *
 *   npx tsx scripts/check-konto-fuehrung.tsx
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { accountModuleHref } from "../components/account-company-card";
import { AccountDashboard } from "../components/account-dashboard";
import {
  buildDashboard,
  lastActivityByActor,
  lastEditsFromAudit,
  MAX_MODULE_PRO_BEARBEITUNG,
} from "../lib/account-dashboard";
import { accountDraftModuleHref, moduleResumeStepId } from "../lib/account-progress";
import { DAUERHAFT_KARTE } from "../lib/dauerhaft-karte";
import {
  CATALOG_STEPS,
  catalogQuestionApplies,
  catalogStepApplies,
  type CatalogStep,
} from "../lib/intake-catalog";
import { INVITE_BLOCKED } from "../lib/invite-copy";
import type { AuditEvent } from "../lib/audit-log";
import { DRAFT_SAVED_WINDOW_MS } from "../lib/audit-log";
import { listAuditStored, recordAudit, setAuditStoreTestHooks } from "../lib/audit-store";
import type { IntakeDraft } from "../lib/intake-draft-shared";
import { ensureGesamt } from "../lib/module/status";
import { emptyAnswers, type IntakeAnswers } from "../lib/types";

function ok(cond: unknown, msg: string) {
  assert.ok(cond, msg);
  console.log("ok:", msg);
}

const OWNER = "gobd-test+fuehrung@mail.grokbot.com";
const MEMBER = "gobd-test+fuehrung-mit@mail.grokbot.com";

// S2 ------------------------------------------------------------------------------
function answerQuestions(answers: IntakeAnswers, step: CatalogStep, count = Infinity, skipFirst = false): IntakeAnswers {
  const katalog = { ...(answers.katalog ?? {}) };
  const visible = step.questions.filter((question) => catalogQuestionApplies(question, answers));
  visible.slice(skipFirst ? 1 : 0, count === Infinity ? undefined : (skipFirst ? 1 : 0) + count).forEach((question) => {
    katalog[question.id] = { status: "bestaetigt", values: {} } as never;
  });
  return { ...answers, katalog };
}

const empty = ensureGesamt(emptyAnswers());
const m01Steps = CATALOG_STEPS.filter((step) => step.when?.modul?.includes("m01") && catalogStepApplies(step, empty));
ok(m01Steps.length >= 3, "Modul 1 hat mehrere Abschnitte (" + m01Steps.length + ")");
const multi = m01Steps.findIndex(
  (step) => step.questions.filter((question) => catalogQuestionApplies(question, empty)).length >= 2,
);
ok(multi >= 0 && multi + 1 < m01Steps.length, "ein Abschnitt mit mehreren Fragen und ein Abschnitt danach");

ok(moduleResumeStepId(empty, "m01") === m01Steps[0].id, "S2: ohne Antworten der erste Abschnitt");

let upTo = empty;
for (let i = 0; i < multi; i += 1) upTo = answerQuestions(upTo, m01Steps[i]);
const partial = answerQuestions(upTo, m01Steps[multi], 1);
ok(
  moduleResumeStepId(partial, "m01") === m01Steps[multi].id,
  "S2: zuletzt beantwortet in einem Abschnitt mit offener Frage: dort weiter, nicht am Modulanfang",
);
const after = answerQuestions(upTo, m01Steps[multi]);
ok(
  moduleResumeStepId(after, "m01") === m01Steps[multi + 1].id,
  "S2: Abschnitt voll beantwortet: der nächste Abschnitt mit offener Frage",
);
// Lücke am Anfang, Stand weiter hinten: zuerst weiter an der letzten Stelle
const gapAtStart = answerQuestions(empty, m01Steps[multi + 1]);
if (multi + 2 < m01Steps.length) {
  ok(
    moduleResumeStepId(gapAtStart, "m01") === m01Steps[multi + 2].id,
    "S2: Stand weiter hinten, Lücke davor: weiter nach dem letzten Stand, nicht am Modulanfang",
  );
}
let everything = empty;
for (const step of m01Steps) everything = answerQuestions(everything, step);
for (let round = 0; round < 3; round += 1) {
  for (const step of CATALOG_STEPS.filter((item) => item.when?.modul?.includes("m01") && catalogStepApplies(item, everything))) {
    everything = answerQuestions(everything, step);
  }
}
const resumeAll = moduleResumeStepId(everything, "m01");
const applicableNow = CATALOG_STEPS.filter((item) => item.when?.modul?.includes("m01") && catalogStepApplies(item, everything));
ok(resumeAll === applicableNow[0].id, "S2: alles beantwortet: erster Abschnitt (Ansehen)");
// erste offene Frage, wenn nach dem letzten Stand nichts mehr offen ist
const holeFirst = answerQuestions(empty, m01Steps[0], Infinity, true);
let holeAnswers = holeFirst;
for (let i = 1; i < m01Steps.length; i += 1) holeAnswers = answerQuestions(holeAnswers, m01Steps[i]);
const holeApplicable = CATALOG_STEPS.filter((item) => item.when?.modul?.includes("m01") && catalogStepApplies(item, holeAnswers));
if (m01Steps[0].questions.filter((question) => catalogQuestionApplies(question, empty)).length >= 2) {
  const hole = moduleResumeStepId(holeAnswers, "m01");
  ok(
    holeApplicable.some((item) => item.id === hole) && hole === holeApplicable[0].id,
    "S2: nach dem letzten Stand nichts offen, davor eine Lücke: erste offene Frage",
  );
}
ok(moduleResumeStepId(empty, "m99") === "", "S2: unbekanntes Modul: kein Schritt");

const draft = { draftKey: "email:x:ent:gesamt", entityId: "ent", documentId: "", stripeSessionId: "", answers: partial } as unknown as Pick<
  IntakeDraft,
  "draftKey" | "answers" | "documentId" | "stripeSessionId" | "entityId"
>;
ok(
  new URL(accountDraftModuleHref(draft, "m01"), "http://x").searchParams.get("schritt") === m01Steps[multi].id,
  "S2: Konto-Link des Entwurfs trägt den Schritt der letzten Stelle",
);
const docHref = new URL(accountModuleHref("doc_1", "m01", partial), "http://x");
ok(docHref.searchParams.get("schritt") === m01Steps[multi].id && !docHref.searchParams.has("modul"), "S2: Konto-Link des Dokuments ebenso");
ok(
  new URL(accountModuleHref("doc_1", "m01"), "http://x").searchParams.get("schritt") === "step-MO",
  "S2: ohne Antworten bleibt der Link der Dokumentenansicht wie bisher (Modulübersicht)",
);

// S3 ------------------------------------------------------------------------------
const ev = (over: Partial<AuditEvent>): AuditEvent => ({
  eventId: "e", at: "2026-12-13T10:14:00.000Z", actorEmail: OWNER, actorRole: "owner", ownerEmail: OWNER,
  entityId: "ent_test", action: "draft.saved", moduleIds: "m01", draftRevision: 1, summary: "", ...over,
});
const bulk = "m01,m03,m04,m05,m08,m09,m14,m15,m17,m18,m19,m21";
const events = [
  ev({ eventId: "vorbelegung", at: "2026-12-13T10:14:00.000Z", moduleIds: bulk }),
  ev({ eventId: "m01", at: "2026-12-13T10:17:00.000Z", moduleIds: "m01" }),
];
const edits = lastEditsFromAudit(events);
ok(MAX_MODULE_PRO_BEARBEITUNG < bulk.split(",").length, "S3: eine Vorbelegung über viele Module ist keine Bearbeitung");
ok(edits.get("m01")?.when === "13.12.2026 11:17", "S3: Modul 1 zeigt die spätere echte Bearbeitung (11:17 Berliner Zeit)");
ok(!edits.has("m03") && !edits.has("m21"), "S3: unberührte Module erben den Zeitstempel der Vorbelegung nicht");
ok(!lastActivityByActor([events[0]]).has(OWNER), "S3: Vorbelegung zählt auch nicht als Tätigkeit der Person");

const answered = ensureGesamt(emptyAnswers());
const m03Step = CATALOG_STEPS.find((step) => step.when?.modul?.includes("m03") && catalogStepApplies(step, answered))!;
const withM03 = answerQuestions(answered, m03Step, 1);
const onlyModulesEdited = lastEditsFromAudit([ev({ eventId: "a", moduleIds: "m03,m06" })]);
const board = buildDashboard(withM03, { hrefFor: (id) => "/x?" + id, lastEdits: onlyModulesEdited });
ok(board.module.find((item) => item.modul === "m03")!.beantwortet > 0 && board.module.find((item) => item.modul === "m03")!.lastEdit !== null, "S3: Modul mit Angaben zeigt die letzte Bearbeitung");
ok(board.module.find((item) => item.modul === "m06")!.lastEdit === null, "S3: Modul ohne Angaben zeigt keine Bearbeitung, auch wenn das Protokoll es nennt");

async function zeitCheck() {
  const dir = mkdtempSync(path.join(tmpdir(), "konto-fuehrung-"));
  setAuditStoreTestHooks({ dir });
  const write = (at: string, revision: number) =>
    recordAudit({
      at, actorEmail: OWNER, actorRole: "owner", ownerEmail: OWNER, entityId: "ent_zeit",
      action: "draft.saved", moduleIds: "m01", draftRevision: revision, summary: "s",
    });
  const t0 = Date.parse("2026-12-13T10:14:00.000Z");
  await write(new Date(t0).toISOString(), 1);
  await write(new Date(t0 + 3 * 60_000).toISOString(), 2);
  const rows = (await listAuditStored("ent_zeit")).filter((row) => row.action === "draft.saved");
  ok(rows.length === 1 && String(rows[0].draftRevision) === "2", "S3: Speichern im Abstand unter 15 Minuten bleibt eine Zeile");
  ok(rows[0].at === new Date(t0 + 3 * 60_000).toISOString(), "S3: die Zeile trägt die Zeit des letzten Speicherns (nicht des ersten)");
  await write(new Date(t0 + 3 * 60_000 + 10 * 60_000).toISOString(), 3);
  ok((await listAuditStored("ent_zeit")).length === 1, "S3: Dauerbearbeitung mit Pausen unter 15 Minuten bleibt eine Zeile");
  await write(new Date(t0 + 3 * 60_000 + 10 * 60_000 + DRAFT_SAVED_WINDOW_MS).toISOString(), 4);
  ok((await listAuditStored("ent_zeit")).length === 2, "S3: nach 15 Minuten Pause beginnt eine neue Zeile");
  setAuditStoreTestHooks(null);
}

// S1 und Mitwirkende ----------------------------------------------------------------
const board2 = buildDashboard(answered, { hrefFor: (id) => "/x?" + id });
const render = (mitwirkende: Parameters<typeof AccountDashboard>[0]["mitwirkende"]) =>
  renderToStaticMarkup(
    createElement(AccountDashboard, {
      entityId: "ent_test", firmName: "Testbetrieb (synthetisch)", board: board2, next: null, writesOpen: true,
      bookingHref: "/fragebogen/paket?paket=mitglied", mitwirkende,
    }),
  );
const base = { ownerEmail: OWNER, ownerName: "", members: [] as never[], activity: new Map(), inviteHref: "/account/firma/ent_test#mitwirkende-heading" };
const open = render(base);
ok(/<h3[^>]*>Mitwirkende<\/h3>/.test(open) && !/Mitwirkende \(\d+\)/.test(open), "Mitwirkende: Überschrift ohne „(0)“");
ok(open.includes(INVITE_BLOCKED.nobodyElse), "Mitwirkende: ohne weitere Person ein klarer Hinweis");
ok(open.includes("Weitere Person einladen") && !open.includes("data-invite-blocked"), "Einladen möglich: Knopf, keine Sperre");
const blocked = render({ ...base, inviteBlocked: { bookingHref: "/fragebogen/paket?paket=mitglied&entity_id=ent_test" } });
ok(blocked.includes("data-invite-blocked") && blocked.includes(INVITE_BLOCKED.title), "S1: gesperrt: Erklärung statt grauem Knopf");
ok(blocked.includes("sobald Ihr Zugang gebucht ist") && blocked.includes("Muss ich klären"), "S1: nennt den Grund und was bis dahin geht");
ok(!blocked.includes("Weitere Person einladen"), "S1: kein Einladen-Knopf, der in eine Sackgasse führt");
ok(
  /data-invite-booking/.test(blocked) && /href="\/fragebogen\/paket\?paket=mitglied&amp;entity_id=ent_test"[^>]*data-invite-booking/.test(blocked) && blocked.includes(DAUERHAFT_KARTE.button),
  "S1: Weg zur Buchung (bestehende Paketwahl paket=mitglied)",
);
const blockedNoBooking = render({ ...base, inviteBlocked: { bookingHref: "" } });
ok(blockedNoBooking.includes(INVITE_BLOCKED.noBooking) && !blockedNoBooking.includes("data-invite-booking"), "S1: ohne Buchungsweg nur die Erklärung, kein toter Link");

const panelSource = readFileSync("app/account/firma/mitwirkende-panel.tsx", "utf8");
ok(panelSource.includes("data-invite-booking") && panelSource.includes("INVITE_BLOCKED.title") && !/disabled=\{pending \|\| Boolean\(inviteBlocked\)\}/.test(panelSource), "S1: Einladungsseite zeigt Erklärung und Buchungsweg, keinen ausgegrauten Knopf");
const firmaPage = readFileSync("app/account/firma/[id]/page.tsx", "utf8");
ok(/dauerhaftCheckoutHref\(entity\.entityId, drafts\)/.test(firmaPage) && firmaPage.includes("bookingHref={bookingHref}"), "S1: Einladungsseite bekommt den Buchungsweg der Firma");

// Wortwahl der neuen Texte -------------------------------------------------------------------
const copy = Object.values(INVITE_BLOCKED).join(" ");
for (const word of ["fertig", "reicht", "garantier", "Garantie", "rechtssicher", "GoBD-konform", "prüfungssicher", "Bestseller", "Minute"]) {
  ok(!copy.toLowerCase().includes(word.toLowerCase()), "Wortwahl: kein „" + word + "“ in den neuen Einladen-Texten");
}
zeitCheck().then(
  () => console.log("check-konto-fuehrung: alles ok"),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
