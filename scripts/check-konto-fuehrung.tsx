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
  dashLead,
  dashNext,
  lastEditsFromAudit,
  latestEditedModule,
  MAX_MODULE_PRO_BEARBEITUNG,
  nurVorbelegt,
} from "../lib/account-dashboard";
import { accountDraftModuleHref, hrefWithStep, moduleFirstOpenStepId, moduleOpenStepId, moduleResumeStepId } from "../lib/account-progress";
import { DAUERHAFT_KARTE } from "../lib/dauerhaft-karte";
import { prefillKnownFacts } from "../lib/intake-catalog";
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


// S2 modulübergreifend + Vorbelegung im Zähler (Prod-Check #434, 13.12.2026) -----------------
{
  const firm = { name: "Testfirma (gobd-test)", street: "Teststr. 1", zip: "12345", city: "Teststadt", stnr: "", ustId: "" };
  const prefilled = prefillKnownFacts(ensureGesamt(emptyAnswers()), firm);
  const ohne = buildDashboard(prefilled, { hrefFor: (id) => "/intake?schritt=x&modul=" + id });
  const mit = buildDashboard(prefilled, { hrefFor: (id) => "/intake?schritt=x&modul=" + id, firm });
  ok(ohne.metrics.angaben === 2, "Vorbedingung: Vorbelegung füllt Firmenname und Standort (2 Fragen in Modul 1)");
  ok(mit.metrics.angaben === 0, "Zähler: vorbelegter Firmenname und Standort zählen nicht als erfasste Angaben");
  ok(mit.metrics.begonnen === 0 && mit.module[0].kategorie === "offen", "Zähler: Modul 1 gilt mit reiner Vorbelegung nicht als begonnen");
  ok(dashLead(mit.metrics).startsWith("0 von 24 Bereichen begonnen, 0 Angaben erfasst"), "Zähler: Kopfzeile nennt 0 Angaben erfasst");
  const gf = JSON.parse(JSON.stringify(prefilled));
  gf.katalog.A01 = { ...gf.katalog.A01, values: { ...gf.katalog.A01.values, gf: "Erika Beispiel" } };
  ok(buildDashboard(gf, { hrefFor: (id) => "/x", firm }).metrics.angaben === 1, "Zähler: eine eigene Angabe in Modul 1 zählt");
  const geaendert = JSON.parse(JSON.stringify(prefilled));
  geaendert.katalog.A01 = { ...geaendert.katalog.A01, values: { ...geaendert.katalog.A01.values, company: "Anderer Name" } };
  ok(!nurVorbelegt(geaendert, "A01", firm), "Zähler: geänderter Firmenname ist eine eigene Angabe");

  // Modul 1 bearbeitet, danach Modul 4: die Karte folgt Modul 4.
  const m04Steps = CATALOG_STEPS.filter((step) => step.when?.modul?.includes("m04") && catalogStepApplies(step, prefilled));
  let stand = answerQuestions(prefilled, m01Steps[multi]);
  stand = answerQuestions(stand, m04Steps[0], 1);
  const lauf = lastEditsFromAudit([
    ev({ eventId: "v", at: "2026-12-13T11:28:49.000Z", moduleIds: bulk }),
    ev({ eventId: "a", at: "2026-12-13T11:30:59.000Z", moduleIds: "m01" }),
    ev({ eventId: "b", at: "2026-12-13T11:32:02.000Z", moduleIds: "m04" }),
  ]);
  const hrefFor = (id: string) => "/intake?draft=d&schritt=" + moduleResumeStepId(stand, id);
  const b = buildDashboard(stand, { hrefFor, lastEdits: lauf, firm });
  const latest = latestEditedModule(b, lauf);
  ok(latest?.modul.modul === "m04", "S2 modulübergreifend: zuletzt bearbeitet ist Modul 4, nicht Modul 1");
  const firstOpen = moduleFirstOpenStepId(stand, "m04");
  const ersteOffen = m04Steps.find((step) =>
    step.questions.some((q) => catalogQuestionApplies(q, stand) && stand.katalog?.[q.id]?.status !== "bestaetigt"),
  );
  ok(Boolean(ersteOffen) && firstOpen === ersteOffen!.id, "S2 modulübergreifend: erste offene Frage von Modul 4 (" + firstOpen + ")");
  const next = dashNext(b, {
    betriebsCheckOffen: false,
    betriebsCheckHref: "",
    latest,
    firstOpenHref: (id) => hrefWithStep(hrefFor(id), moduleFirstOpenStepId(stand, id)),
  });
  ok(next?.title.startsWith("Modul 4 "), "S2 modulübergreifend: „Ihr nächster Schritt“ nennt Modul 4 (" + next?.title + ")");
  const ziel = new URL(next!.href, "http://x");
  ok(ziel.searchParams.get("schritt") === firstOpen && !ziel.searchParams.has("modul"), "S2 modulübergreifend: Link führt zur ersten offenen Frage von Modul 4");
  ok(next!.text.includes("12:32"), "S3: „Zuletzt bearbeitet“ der Karte ist die jüngste Speicherung über alle Module (12:32)");
  ok(!next!.text.includes("12:30"), "S3: nicht die Zeit von Modul 1");
  const nextOhne = dashNext(b, { betriebsCheckOffen: false, betriebsCheckHref: "" });
  ok(nextOhne?.title.startsWith("Modul 1 "), "ohne Protokoll bleibt es beim ersten begonnenen Modul");
  const page = readFileSync("app/account/page.tsx", "utf8");
  ok(page.includes("latestEditedModule(board, lastEdits)") && page.includes("continueHrefFor={companyContinue.get(entityId)}"), "S2 modulübergreifend: Konto-Seite nutzt das zuletzt bearbeitete Modul für Karte und Firmenkarte");
}


// Modul 1 „Beginnen“ nach Vorbelegung (Fund 13.12.2026, #438+#439) ----------------------------
{
  const firm = { name: "Testfirma (gobd-test)", street: "Teststr. 1", zip: "12345", city: "Teststadt", stnr: "", ustId: "" };
  const prefilled = prefillKnownFacts(ensureGesamt(emptyAnswers()), firm);
  const d = (answers: IntakeAnswers) =>
    ({ draftKey: "email:x:ent:gesamt", entityId: "ent", documentId: "", stripeSessionId: "", answers }) as unknown as Pick<
      IntakeDraft,
      "draftKey" | "answers" | "documentId" | "stripeSessionId" | "entityId"
    >;
  const schritt = (href: string) => new URL(href, "http://x").searchParams.get("schritt");
  ok(moduleOpenStepId(prefilled, "m01") !== m01Steps[0].id, "Vorbedingung: ohne Firmendaten zählt die Vorbelegung wie bisher als beantwortet");
  ok(moduleOpenStepId(prefilled, "m01", firm) === m01Steps[0].id, "Beginnen: nur vorbelegter Firmenname und Standort: Modul 1 öffnet am Anfang");
  ok(schritt(accountDraftModuleHref(d(prefilled), "m01", undefined, firm)) === m01Steps[0].id, "Beginnen: Konto-Link des Entwurfs führt an den Anfang von Modul 1");
  ok(new URL(accountModuleHref("doc_1", "m01", prefilled, firm), "http://x").searchParams.get("schritt") === m01Steps[0].id, "Beginnen: Konto-Link des Dokuments ebenso");
  const gf = JSON.parse(JSON.stringify(prefilled));
  gf.katalog.A01 = { ...gf.katalog.A01, values: { ...gf.katalog.A01.values, gf: "Erika Beispiel" } };
  ok(moduleOpenStepId(gf, "m01", firm) === m01Steps[0].id || m01Steps.some((s) => s.id === moduleOpenStepId(gf, "m01", firm)), "Beginnen: eigene Angabe in Modul 1 führt in Modul 1 (" + moduleOpenStepId(gf, "m01", firm) + ")");
  ok(moduleOpenStepId(gf, "m01", firm) !== "step-M01c" || m01Steps[0].id === "step-M01c", "Beginnen: eigene Angabe in A01, UO01 nur vorbelegt: nicht hinter die offenen Fragen springen");
  const anders = JSON.parse(JSON.stringify(prefilled));
  anders.katalog.A01 = { ...anders.katalog.A01, values: { ...anders.katalog.A01.values, company: "Anderer Name" } };
  ok(nurVorbelegt(anders, "A01", firm) === false && m01Steps.some((s) => s.id === moduleOpenStepId(anders, "m01", firm)), "Beginnen: geänderter Firmenname zählt als Angabe, Link bleibt in Modul 1");
  for (const m of ["m02", "m04"]) {
    ok(moduleOpenStepId(prefilled, m, firm) === moduleOpenStepId(prefilled, m), "Beginnen: " + m + " unverändert gegenüber #438");
  }
  const page = readFileSync("app/account/page.tsx", "utf8");
  ok(page.includes("accountDraftModuleHref(draft, modulId, { covered }, entity)") && page.includes("accountModuleHref(row.documentId, modulId, answers, entity)"), "Beginnen: Konto-Seite gibt die Firmendaten an die Modul-Links");
}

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
