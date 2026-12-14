/**
 * Sprung in ein Modul: für alle 24 Module und alle Status ist der Ziel-Schritt
 * vorhanden und bleibt gewählt. „Später“ wird beim Öffnen auf „Im Tool beschreiben“
 * gestellt; ausdrücklich „nicht vorhanden“, „bestehende Dokumentation“ und „Nicht relevant“
 * bleiben beim Öffnen unverändert (N-6, Hinweis im Modul), ohne Begründung, Verweis, Link
 * oder Upload zu verlieren. Synthetische Daten, kein Netz.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { accountDraftModuleHref } from "../lib/account-progress";
import { CATALOG_STEPS, catalogStepApplies, MODUL_UEBERSICHT_STEP_ID } from "../lib/intake-catalog";
import type { IntakeDraft } from "../lib/intake-draft-shared";
import { MODULE } from "../lib/module/katalog";
import { CHECK_FRAGEN, effectiveModulStatus, ensureGesamt, setCheckAntwort, setModulEintrag } from "../lib/module/status";
import { MODUL_STATUSES, type ModulEintrag, type ModulStatus } from "../lib/module/typen";
import { firstModulStepIndex, modulStepId, openModulSprung, requestedStep, ruhenderModulStatus } from "../lib/modul-sprung";
import { emptyAnswers, type IntakeAnswers } from "../lib/types";

function ok(cond: unknown, msg: string) {
  assert.ok(cond, msg);
}

const EXTRA = {
  reason: "Begründung (synthetisch)",
  ref: "Verweis (synthetisch)",
  link: "https://example.invalid/doku",
  uploadUrl: "blob://synthetisch/upload.pdf",
  uploadName: "upload.pdf",
  uploadSize: 1234,
};

function withStatus(base: IntakeAnswers, modulId: string, status: ModulStatus): IntakeAnswers {
  const eintrag: ModulEintrag = { status, ...EXTRA };
  return setModulEintrag(base, modulId, eintrag);
}

const bases: Array<[string, IntakeAnswers]> = [
  ["leer", ensureGesamt(emptyAnswers())],
  ["Betriebs-Check überall Nein", CHECK_FRAGEN.reduce((a, f) => setCheckAntwort(a, f.key, "nein"), ensureGesamt(emptyAnswers()))],
  ["Betriebs-Check überall Ja", CHECK_FRAGEN.reduce((a, f) => setCheckAntwort(a, f.key, "ja"), ensureGesamt(emptyAnswers()))],
];

let cases = 0;
let ausgeblendet = 0;
let ruhend = 0;
for (const [baseName, base] of bases) {
  for (const modul of MODULE) {
    const stepId = modulStepId(modul.id);
    ok(stepId, `${modul.id}: hat einen Schritt im Katalog`);
    for (const status of MODUL_STATUSES) {
      const answers = withStatus(base, modul.id, status);
      const label = `${baseName} · ${modul.id} · ${status}`;
      // Drei Wege in dieselbe Zielseite: Schritt+Modul (Konto-Link), nur Schritt, nur Modul.
      for (const [schritt, param] of [[stepId, modul.id], [stepId, ""], ["", modul.id]] as const) {
        const before = JSON.stringify(answers.module?.check ?? {});
        const opened = openModulSprung(answers, schritt, param);
        const req = requestedStep(answers, schritt, param);
        // Betriebs-Check-Antworten ändert das Öffnen nie.
        ok(JSON.stringify(opened.answers.module?.check ?? {}) === before, `${label}: Betriebs-Check unverändert (Öffnen)`);
        ok(JSON.stringify(req.answers.module?.check ?? {}) === before, `${label}: Betriebs-Check unverändert (Anfrage)`);
        // Ausdrücklich „nicht vorhanden“, „extern“, „Nicht relevant“: das Öffnen ändert nichts (N-6).
        const ruht = ruhenderModulStatus(answers, modul.id);
        if (ruht) {
          ok(opened.answers === answers && req.answers === answers && !opened.geoeffnet && !req.geoeffnet, `${label}: Öffnen ändert keine Antwort`);
          ok(req.step !== null, `${label}: Modul öffnet mit Hinweis (${schritt || "-"}/${param || "-"})`);
          const zielRuht = CATALOG_STEPS[req.step!];
          ok(zielRuht.id === `step-M${modul.id.slice(1)}` || zielRuht.when?.modul?.includes(modul.id), `${label}: Ziel gehört zum Modul`);
          // Gespeicherter Eintrag bleibt; wirksam ist er nur ohne Sperre (F4: gesperrte Markierung bleibt gespeichert).
          const gespeichertRuht = req.answers.module?.status?.[modul.id]?.status;
          ok(
            effectiveModulStatus(req.answers, modul.id).status === ruht || (gespeichertRuht === "nicht_relevant" && ruht === "nicht_relevant"),
            `${label}: Status bleibt ${ruht}`,
          );
          const keptRuht = req.answers.module?.status?.[modul.id] as ModulEintrag;
          for (const [key, value] of Object.entries(EXTRA)) {
            ok((keptRuht as Record<string, unknown>)[key] === value, `${label}: ${key} bleibt erhalten`);
          }
          ruhend += 1;
          cases += 1;
          continue;
        }
        // Blendet ein „Nein“ die Fragen trotz Status „Im Tool beschreiben“ aus, bleibt das bisherige Verhalten.
        const sichtbar = firstModulStepIndex(setModulEintrag(answers, modul.id, { ...(answers.module?.status?.[modul.id] as ModulEintrag), status: "tool" }), modul.id) !== null;
        if (!sichtbar) {
          ok(opened.step === null && !opened.geoeffnet && opened.answers === answers, `${label}: ausgeblendet durch Betriebs-Check, nichts geändert`);
          ok(req.answers === answers, `${label}: ausgeblendet durch Betriebs-Check, Angaben unverändert`);
          ausgeblendet += 1;
          cases += 1;
          continue;
        }
        ok(req.step !== null, `${label}: Ziel-Schritt vorhanden (${schritt || "-"}/${param || "-"})`);
        const target = CATALOG_STEPS[req.step!];
        ok(catalogStepApplies(target, req.answers), `${label}: Ziel-Schritt ${target.id} ist sichtbar`);
        ok(
          target.id === `step-M${modul.id.slice(1)}` || target.when?.modul?.includes(modul.id),
          `${label}: Ziel-Schritt gehört zum Modul`,
        );
        ok(effectiveModulStatus(req.answers, modul.id).status === "tool", `${label}: Status Im Tool beschreiben`);
        const kept = req.answers.module?.status?.[modul.id] as ModulEintrag;
        for (const [key, value] of Object.entries(EXTRA)) {
          ok((kept as Record<string, unknown>)[key] === value, `${label}: ${key} bleibt erhalten`);
        }
        // „Nicht relevant“ gilt bei Grundmodulen und gesperrten Modulen nicht (effektiv schon „tool“): dann ist keine Umstellung nötig.
        ok(Boolean(req.geoeffnet) === (effectiveModulStatus(answers, modul.id).status !== "tool"), `${label}: Umstellung nur wenn nötig`);
        // Zweiter Aufruf (Wiederherstellung, Zurück-Taste): derselbe Schritt, keine weitere Umstellung.
        const again = requestedStep(req.answers, schritt, param);
        ok(again.step === req.step && !again.geoeffnet, `${label}: Ziel bleibt gewählt`);
        ok(JSON.stringify(again.answers.module?.check ?? {}) === before, `${label}: Betriebs-Check unverändert (zweiter Aufruf)`);
        cases += 1;
      }
    }
  }
}

// Jeder sichtbare Schritt eines Moduls bleibt gewählt (Weiter ausfüllen an der letzten Stelle).
{
  for (const modul of MODULE) {
    const answers = withStatus(ensureGesamt(emptyAnswers()), modul.id, "tool");
    for (const [index, step] of CATALOG_STEPS.entries()) {
      if (!(step.id === `step-M${modul.id.slice(1)}` || step.when?.modul?.includes(modul.id))) continue;
      if (!catalogStepApplies(step, answers)) continue;
      const req = requestedStep(answers, step.id, "");
      ok(req.step === index, `${modul.id}: ${step.id} bleibt gewählt`);
    }
  }
}

// Andere Module und Daten bleiben unberührt.
{
  const base = withStatus(ensureGesamt(emptyAnswers()), "m02", "offen");
  const other = withStatus(base, "m03", "extern");
  const req = requestedStep(other, "step-M02", "m02");
  ok(effectiveModulStatus(req.answers, "m03").status === "extern", "andere Module bleiben unverändert");
  ok(JSON.stringify(req.answers.katalog) === JSON.stringify(other.katalog), "Antworten bleiben unverändert");
}

// Übersicht und Fokus: step-MO öffnet nichts.
{
  const answers = withStatus(ensureGesamt(emptyAnswers()), "m02", "offen");
  const mo = openModulSprung(answers, MODUL_UEBERSICHT_STEP_ID, "m02");
  ok(mo.step === null && !mo.geoeffnet && mo.answers === answers, "step-MO mit ?modul= ändert nichts");
  const plain = requestedStep(answers, MODUL_UEBERSICHT_STEP_ID, "m02");
  ok(plain.step !== null && CATALOG_STEPS[plain.step].id === MODUL_UEBERSICHT_STEP_ID, "step-MO bleibt gewählt");
  ok(requestedStep(answers, "", "").step === null, "ohne Anfrage bleibt der gespeicherte Stand");
}

// Konto-Links: direkt in die Fragen; extern wird angesehen, nicht umgestellt.
{
  function draftWith(answers: IntakeAnswers): IntakeDraft {
    return { draftKey: "email:gobd-test+sprung@mail.grokbot.com:ent_x:gesamt", email: "gobd-test+sprung@mail.grokbot.com", stripeSessionId: "", documentId: "", entityId: "ent_x", step: 3, answers, updatedAt: "2026-12-13T10:00:00.000Z" } as IntakeDraft;
  }
  for (const modul of MODULE) {
    for (const status of MODUL_STATUSES) {
      const href = accountDraftModuleHref(draftWith(withStatus(ensureGesamt(emptyAnswers()), modul.id, status)), modul.id);
      const url = new URL(href, "http://local.invalid");
      const schritt = url.searchParams.get("schritt");
      if (ruhenderModulStatus(withStatus(ensureGesamt(emptyAnswers()), modul.id, status), modul.id) === "extern") ok(schritt === MODUL_UEBERSICHT_STEP_ID, `Link ${modul.id} extern: Modulübersicht`);
      else {
        ok(Boolean(schritt) && schritt !== MODUL_UEBERSICHT_STEP_ID, `Link ${modul.id} ${status}: Fragen des Moduls`);
        const opened = requestedStep(withStatus(ensureGesamt(emptyAnswers()), modul.id, status), schritt ?? "", "");
        ok(opened.step !== null && CATALOG_STEPS[opened.step].id === schritt, `Link ${modul.id} ${status}: Ziel ist sichtbar und bleibt gewählt`);
      }
    }
  }
}

// Wiederherstellung: der angefragte Schritt steht vor dem gespeicherten Stand.
{
  const form = readFileSync("app/intake/intake-form.tsx", "utf8");
  const at = form.indexOf("requestedStep(prefilled, initialStepId, focusModulId)");
  const resume = form.indexOf("resumeIntakeStep({", at);
  ok(at > 0 && resume > at && /req\.step \?\?\s*resumeIntakeStep/.test(form), "Wiederherstellung: angefragter Schritt vor dem gespeicherten Stand");
  ok(/requestedStep\(answersRef\.current, parsed\.schritt, parsed\.modul\)/.test(form), "Zurück-Taste nutzt dieselbe Auflösung");
}

// Einladen im Fragebogen entfernt (Philip 13.12.): kein Einladen-Link oder -Button in den Modulen.
{
  const page = readFileSync("app/fragebogen/page.tsx", "utf8");
  const form = readFileSync("app/intake/intake-form.tsx", "utf8");
  const hintSrc = readFileSync("components/intake-question-hint.tsx", "utf8");
  ok(!page.includes("inviteOpen") && !form.includes("inviteOpen"), "kein inviteOpen mehr im Fragebogen");
  ok(!/<a\b|<button\b|href=/.test(hintSrc) && !/einladen/i.test(hintSrc.replace(/\/\*[\s\S]*?\*\//g, "")), "Hinweis im Modul ohne Link und ohne Einladen");
  const moduleSrc = ["components/intake-questionnaire.tsx", "components/betriebs-check.tsx", "app/intake/intake-form.tsx"]
    .map((file) => readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, ""))
    .join("\n");
  ok(!/einladen/i.test(moduleSrc) && !moduleSrc.includes("/account/firma/") && !/invite/i.test(moduleSrc), "Module ohne Einladen-Text, Einladen-Route und Einladungs-Komponente");
  // Einladen und Module zuweisen auf der Firmenseite, mit dem bestehenden Panel der Mitwirkenden-Seite.
  const daten = readFileSync("app/account/firma/[id]/daten/page.tsx", "utf8");
  ok(daten.includes("<MitwirkendePanel") && daten.includes('from "../../mitwirkende-panel"'), "Firmenseite: Mitwirkende mit Einladen und Modulzuweisung (bestehendes Panel)");
  ok(daten.includes("v3InvitePrepayDenial(email)"), "Firmenseite: gleiche Sperre vor der Buchung wie bisher");
  const panel = readFileSync("app/account/firma/mitwirkende-panel.tsx", "utf8");
  ok(panel.includes('fetch("/api/auth/invite"') && panel.includes("<legend>Module</legend>"), "Panel: Einladung mit Modulauswahl über /api/auth/invite");
  ok(readFileSync("app/account/page.tsx", "utf8").includes("firmaDatenPath(entityId)}#mitwirkende-heading"), "Dashboard: Einladen führt zur Firmenseite");
}

// Modulübersicht: Status-Auswahl lesbar (Mindestbreite, Handy: Karten statt Tabelle) und Uploads bleiben beim Statuswechsel.
{
  const css = readFileSync("app/globals.css", "utf8");
  ok(/\.modul-table \.modul-status-select \{\s*min-width: 15rem;/.test(css), "Status-Auswahl hat Mindestbreite");
  ok(/@media \(max-width: 720px\) \{\s*\.modul-table,/.test(css), "Handy: Zeilen untereinander");
  const bc = readFileSync("components/betriebs-check.tsx", "utf8");
  ok(bc.includes('className="modul-status-select"') && bc.includes("\n                            ...current,\n                            status,"), "Statuswechsel behält Upload-Felder");
}

ok(ruhend > 0, "Ruhende Status wurden geprüft");
ok(ausgeblendet === 0, "Kein Modul bleibt durch den Betriebs-Check unsichtbar, auch Modul 12 bei Personal und Zeiterfassung Nein");

// Modul 12 bei Betriebs-Check „Personal = Nein“ (Prod-Check #438): Beginnen und „Im Tool beschreiben“ öffnen Modul 12.
{
  const nein = CHECK_FRAGEN.reduce((a, f) => setCheckAntwort(a, f.key, "nein"), ensureGesamt(emptyAnswers()));
  const personalNein = setCheckAntwort(nein, "personal", "nein");
  for (const [name, answers] of [
    ["Status aus dem Betriebs-Check (nicht vorhanden)", personalNein],
    ["Status „Im Tool beschreiben“", withStatus(personalNein, "m12", "tool")],
  ] as Array<[string, IntakeAnswers]>) {
    for (const [schritt, param] of [["step-M12", "m12"], ["step-M12", ""], ["", "m12"]] as const) {
      const req = requestedStep(answers, schritt, param);
      ok(req.step !== null && CATALOG_STEPS[req.step].id === "step-M12", `Modul 12, Personal Nein, ${name}: Ziel ist step-M12 (${schritt || "-"}/${param || "-"}), nicht Modul 1 oder Übersicht`);
      ok(req.step !== null && catalogStepApplies(CATALOG_STEPS[req.step], req.answers), `Modul 12, Personal Nein, ${name}: Schritt sichtbar`);
      ok(effectiveModulStatus(req.answers, "m12").status === "tool", `Modul 12, Personal Nein, ${name}: steht auf Im Tool beschreiben`);
    }
  }
  // N-6 (Prod-Check #456, Befund 4): ausdrücklich „nicht vorhanden“ bleibt beim Öffnen stehen, das Modul öffnet mit Hinweis.
  const ausdruecklich = withStatus(personalNein, "m12", "nicht_vorhanden");
  for (const [schritt, param] of [["step-M12", "m12"], ["step-M12", ""], ["", "m12"]] as const) {
    const req = requestedStep(ausdruecklich, schritt, param);
    ok(req.step !== null && CATALOG_STEPS[req.step].id === "step-M12", `Modul 12 ausdrücklich nicht vorhanden: öffnet step-M12 (${schritt || "-"}/${param || "-"})`);
    ok(req.answers === ausdruecklich && effectiveModulStatus(req.answers, "m12").status === "nicht_vorhanden", "Modul 12 ausdrücklich nicht vorhanden: Status bleibt, Öffnen ändert nichts");
  }
  // Ohne Öffnen bleibt Modul 12 im linearen Ablauf ausgeblendet, solange der Status nicht „Im Tool beschreiben“ ist.
  ok(!catalogStepApplies(CATALOG_STEPS.find((s) => s.id === "step-M12")!, personalNein), "Modul 12, Personal Nein: ohne Öffnen weiter nicht im Ablauf");
}
console.log(`${ruhend} davon ohne Statusänderung geöffnet (nicht vorhanden, extern, Nicht relevant); check-modul-sprung: ${cases} Fälle (3 Ausgangslagen × 24 Module × 5 Status × 3 Wege), alles ok`);
