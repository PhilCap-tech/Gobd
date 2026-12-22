/**
 * Konto-Übersicht (Design A, 13.12.2026): Stand der 24 Bereiche einer Firma.
 * Reine Logik ohne Store, Stripe oder Mail. Eine Quelle für alle Zahlen:
 * `modulFortschritt` (Fragen je Modul, wie in der Modul-Übersicht). Kopfzahlen,
 * Teil-Zähler, Filter-Zähler und Modulzeilen lesen dieselben Werte.
 */
import type { AuditEvent } from "@/lib/audit-log";
import { formatAuditWhen } from "@/lib/audit-log";
import { MODULE, TEIL_KURZ, TEIL_TITEL } from "@/lib/module/katalog";
import { effectiveModulStatus, modulFortschritt, nichtRelevantGrundFehlt } from "@/lib/module/status";
import {
  NICHT_RELEVANT_GRUND_ERGAENZEN,
  bereinigeGrund,
  nichtRelevantAbwaehlbar,
  nichtRelevantAufgehobenText,
  nichtRelevantSperreText,
  nichtRelevantSperreZiel,
} from "@/lib/module/nicht-relevant";
import type { ModulTeil } from "@/lib/module/typen";
import { moduleIdList } from "@/lib/memberships";
import type { IntakeAnswers } from "@/lib/types";
import { offeneVorschlaegeAnzahl } from "@/lib/vorschlag-status";
import { KERN_MODULE_IDS, openItemsProgress, type OpenItemsProgress } from "@/lib/intake-offene-punkte";

import { type DashFilter, type DashKategorie } from "@/lib/account-dashboard-filter";

export * from "@/lib/account-dashboard-filter";

export type DashLastEdit = { who: string; when: string; /** ISO-Zeit des Speicherns, zum Vergleich über alle Module. */ at: string };

export type DashModul = {
  modul: string;
  nr: number;
  titel: string;
  teil: ModulTeil;
  beantwortet: number;
  gesamt: number;
  kategorie: DashKategorie;
  /** Modulstatus „nicht vorhanden“ ohne Angaben: Badge zeigt das statt „Offen“. */
  nichtVorhanden: boolean;
  /** Status „Nicht relevant“ (Dashboard-Aktion): zählt als abgeschlossen, eigener Badge. */
  nichtRelevant: boolean;
  /** Ausdrücklich „Später ausfüllen“ gesetzt (Status offen). Sieht im Dashboard anders aus als „Im Tool beschreiben“. */
  spaeter: boolean;
  /** Bereinigter Kurzgrund bei „Nicht relevant“, sonst leer. */
  nichtRelevantGrund: string;
  /** Aktion „Nicht relevant“ möglich (kein Grundmodul). */
  abwaehlbar: boolean;
  /** Hinweis, warum „Nicht relevant“ gesperrt ist (Betriebs-Check oder Stammdaten bejahen den Bereich), sonst leer. */
  nichtRelevantSperre: string;
  /** Link zur auslösenden Angabe (Betriebs-Check, Stammdaten, Fragebogenfeld, Systemliste); null ohne Sperre. */
  nichtRelevantSperreLink: { href: string; text: string } | null;
  /** „Nicht relevant“ ist gespeichert, gilt aber nicht mehr, weil die Angaben den Bereich bejahen (Hinweis), sonst leer. */
  nichtRelevantAufgehoben: string;
  /** Alteintrag „Nicht relevant“ ohne Grund: offener Punkt „Bitte Begründung ergänzen“. */
  grundFehlt: boolean;
  /** Das Modul hat schon Angaben: „Nicht relevant“ verlangt eine Bestätigung. */
  hatAngaben: boolean;
  /** Titel/Ablageort oder Dateiname der verknüpften Unterlage (nur extern). */
  externRef: string;
  /** „x von y Fragen beantwortet“, „Bestehende Dokumentation verknüpft …“ oder „Noch keine Angaben“. */
  fortschritt: string;
  lastEdit: DashLastEdit | null;
  /** Offene Vorschläge in diesem Modul (vorausgefüllt, noch nicht bestätigt). */
  vorschlaege: number;
  href: string;
};

export type DashTeil = { teil: ModulTeil; titel: string; kurz: string; module: DashModul[]; begonnen: number };

export type DashMetrics = {
  gesamt: number;
  /** abgeschlossen + mit Angaben */
  begonnen: number;
  /** Summe der beantworteten Fragen */
  angaben: number;
  abgeschlossen: number;
  mitAngaben: number;
  extern: number;
  offen: number;
};

export type DashNext = { title: string; text: string; href: string; action: string };

export type Dashboard = {
  module: DashModul[];
  teile: DashTeil[];
  metrics: DashMetrics;
  filterCounts: Record<DashFilter, number>;
  /** Priorisierte Offene-Punkte-Führung (exakt konsistent mit reviewOpenItems). */
  fuehrung: OpenItemsProgress;
};

export function dashKategorie(item: { beantwortet: number; gesamt: number; extern: boolean }): DashKategorie {
  if (item.extern) return "extern";
  if (item.gesamt > 0 && item.beantwortet >= item.gesamt) return "abgeschlossen";
  if (item.beantwortet > 0) return "angaben";
  return "offen";
}

export function fragenText(beantwortet: number, gesamt: number): string {
  return `${beantwortet} von ${gesamt} Fragen beantwortet`;
}

/**
 * Ein Speichern, das mehr Module berührt, ist keine Bearbeitung eines Moduls,
 * sondern eine Vorbelegung (Betriebs-Check, Branchenvorlage): sie schreibt viele
 * Fragen auf einmal. Solche Einträge zählen nicht als „zuletzt bearbeitet“.
 */
export const MAX_MODULE_PRO_BEARBEITUNG = 4;

/** Letzte Bearbeitung je Modul aus dem Änderungsprotokoll (Entwurf gespeichert, Datei hochgeladen). */
export function lastEditsFromAudit(events: readonly AuditEvent[]): Map<string, DashLastEdit> {
  const sorted = [...events].sort((a, b) => b.at.localeCompare(a.at));
  const out = new Map<string, DashLastEdit>();
  for (const event of sorted) {
    if (event.action !== "draft.saved" && event.action !== "upload.added") continue;
    const when = formatAuditWhen(event.at);
    if (!when || !event.actorEmail.trim()) continue;
    const ids = moduleIdList(event.moduleIds);
    if (ids.length > MAX_MODULE_PRO_BEARBEITUNG) continue;
    for (const id of ids) {
      if (!out.has(id)) out.set(id, { who: event.actorEmail.trim(), when, at: event.at });
    }
  }
  return out;
}

export type DashActivity = { modulNr: number; modulTitel: string; when: string };

/** Letzte Bearbeitung je Person (Mail klein geschrieben) aus dem Änderungsprotokoll. */
export function lastActivityByActor(events: readonly AuditEvent[]): Map<string, DashActivity> {
  const sorted = [...events].sort((a, b) => b.at.localeCompare(a.at));
  const out = new Map<string, DashActivity>();
  for (const event of sorted) {
    if (event.action !== "draft.saved" && event.action !== "upload.added") continue;
    const key = event.actorEmail.trim().toLowerCase();
    if (!key || out.has(key)) continue;
    const ids = moduleIdList(event.moduleIds);
    if (ids.length > MAX_MODULE_PRO_BEARBEITUNG) continue;
    const modul = MODULE.find((item) => ids.includes(item.id));
    const when = formatAuditWhen(event.at);
    if (!modul || !when) continue;
    out.set(key, { modulNr: modul.nr, modulTitel: modul.titel, when });
  }
  return out;
}

export type DashFirm = { name?: string; street?: string; zip?: string; city?: string; stnr?: string; ustId?: string };

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/**
 * Fragen, die nur aus den Firmendaten vorbelegt sind (Firmenname, Standort und
 * ihre Spiegelung in UO01), sind keine erfassten Angaben des Kunden. Sobald ein
 * Wert abweicht, etwas dazukommt oder ein Stand gesetzt ist, zählt die Frage.
 */
export function nurVorbelegt(answers: IntakeAnswers, questionId: string, firm?: DashFirm | null): boolean {
  const entry = answers.katalog?.[questionId];
  if (!entry || entry.status || !firm) return false;
  const values = entry.values ?? {};
  const filled = Object.entries(values).filter(([, value]) =>
    Array.isArray(value) ? value.length > 0 : typeof value === "string" ? value.trim() !== "" : value != null && value !== false,
  );
  if (filled.length === 0) return false;
  const name = text(firm.name);
  const standort = [text(firm.street), [text(firm.zip), text(firm.city)].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const gleich = (value: unknown, soll: string) => Boolean(soll) && text(value) === soll;
  if (questionId === "A01") {
    return filled.every(([key, value]) => (key === "company" && gleich(value, name)) || (key === "standort" && gleich(value, standort)));
  }
  if (questionId === "UO01") {
    const a01 = answers.katalog?.A01?.values ?? {};
    const gesellschaften = [
      text(a01.company),
      firm.stnr?.trim() ? `Steuernummer: ${firm.stnr.trim()}` : "",
      firm.ustId?.trim() ? `USt-IdNr.: ${firm.ustId.trim()}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    const a01Standort = typeof a01.standort === "string" ? a01.standort.trim() : standort;
    return filled.every(
      ([key, value]) =>
        (key === "gesellschaften" && (gleich(value, gesellschaften) || gleich(value, name))) ||
        (key === "standorte" && (gleich(value, a01Standort) || gleich(value, standort))),
    );
  }
  return false;
}

function modulFortschrittOhneVorbelegung(
  answers: IntakeAnswers,
  modulId: string,
  firm?: DashFirm | null,
): { beantwortet: number; gesamt: number } {
  const basis = modulFortschritt(answers, modulId);
  if (!firm || modulId !== "m01") return basis;
  const abzug = ["A01", "UO01"].filter((id) => nurVorbelegt(answers, id, firm)).length;
  return { beantwortet: Math.max(0, basis.beantwortet - abzug), gesamt: basis.gesamt };
}

/** Gleicher Link, aber auf einen Schritt des Fragebogens (leer: unverändert). */
function hrefMitSchritt(href: string, stepId: string): string {
  if (!href || !stepId) return href;
  const url = new URL(href, "http://local.invalid");
  url.searchParams.set("schritt", stepId);
  url.searchParams.delete("modul");
  return `${url.pathname}?${url.searchParams.toString()}`;
}

export function buildDashboard(
  answers: IntakeAnswers,
  options: {
    hrefFor: (modulId: string) => string;
    lastEdits?: ReadonlyMap<string, DashLastEdit> | null;
    /** Firmendaten: Vorbelegung aus Firmenname und Standort zählt nicht als Angabe. */
    firm?: DashFirm | null;
  },
): Dashboard {
  const rows: DashModul[] = MODULE.map((modul) => {
    const { beantwortet, gesamt } = modulFortschrittOhneVorbelegung(answers, modul.id, options.firm);
    const eintrag = effectiveModulStatus(answers, modul.id);
    const extern = eintrag.status === "extern";
    const stored = answers.module?.status?.[modul.id];
    const externRef = extern ? (stored?.ref || stored?.uploadName || "").trim() : "";
    const nichtRelevant = eintrag.status === "nicht_relevant";
    const grundFehlt = nichtRelevantGrundFehlt(answers, modul.id);
    const abwaehlbar = nichtRelevantAbwaehlbar(modul.id);
    const sperreZiel = abwaehlbar ? nichtRelevantSperreZiel(answers, modul.id) : null;
    const ausAngaben = dashKategorie({ beantwortet, gesamt, extern });
    // Alteintrag „Nicht relevant“ ohne Grund: auch bei vollständigen Angaben nicht erledigt (N-2).
    const kategorie: DashKategorie = nichtRelevant
      ? "abgeschlossen"
      : grundFehlt && ausAngaben === "abgeschlossen"
        ? "angaben"
        : ausAngaben;
    const fortschritt = grundFehlt
      ? NICHT_RELEVANT_GRUND_ERGAENZEN
      : nichtRelevant
      ? "Als nicht relevant markiert"
      : extern
      ? externRef
        ? `Bestehende Dokumentation verknüpft: ${externRef}`
        : "Bestehende Dokumentation verknüpft"
      : beantwortet > 0 && gesamt > 0
        ? fragenText(beantwortet, gesamt)
        : "Noch keine Angaben";
    return {
      modul: modul.id,
      nr: modul.nr,
      titel: modul.titel,
      teil: modul.teil,
      beantwortet,
      gesamt,
      kategorie,
      nichtVorhanden: kategorie === "offen" && eintrag.status === "nicht_vorhanden",
      nichtRelevant,
      spaeter: stored?.status === "offen",
      nichtRelevantGrund: nichtRelevant ? bereinigeGrund(eintrag.reason) : "",
      abwaehlbar,
      nichtRelevantSperre: abwaehlbar ? nichtRelevantSperreText(answers, modul.id) : "",
      nichtRelevantSperreLink: sperreZiel
        ? { href: hrefMitSchritt(options.hrefFor(modul.id), sperreZiel.stepId) + (sperreZiel.anker ? "#" + sperreZiel.anker : ""), text: sperreZiel.linkText }
        : null,
      nichtRelevantAufgehoben: abwaehlbar ? nichtRelevantAufgehobenText(answers, modul.id) : "",
      grundFehlt,
      hatAngaben: beantwortet > 0,
      externRef,
      fortschritt,
      // Nur Module mit Angaben (oder extern verknüpft) können „zuletzt bearbeitet“ zeigen.
      lastEdit: beantwortet > 0 || extern ? (options.lastEdits?.get(modul.id) ?? null) : null,
      vorschlaege: offeneVorschlaegeAnzahl(answers, modul.id),
      href: options.hrefFor(modul.id),
    };
  });
  const count = (k: DashKategorie) => rows.filter((item) => item.kategorie === k).length;
  const metrics: DashMetrics = {
    gesamt: rows.length,
    abgeschlossen: count("abgeschlossen"),
    mitAngaben: count("angaben"),
    extern: count("extern"),
    offen: count("offen"),
    begonnen: count("abgeschlossen") + count("angaben"),
    angaben: rows.reduce((sum, item) => sum + item.beantwortet, 0),
  };
  const teile: DashTeil[] = ([1, 2, 3, 4] as ModulTeil[]).map((teil) => {
    const inTeil = rows.filter((item) => item.teil === teil);
    return {
      teil,
      titel: TEIL_TITEL[teil],
      kurz: TEIL_KURZ[teil],
      module: inTeil,
      begonnen: inTeil.filter((item) => item.kategorie === "abgeschlossen" || item.kategorie === "angaben").length,
    };
  });
  return {
    module: rows,
    teile,
    metrics,
    filterCounts: {
      alle: rows.length,
      angaben: metrics.mitAngaben,
      offen: metrics.offen,
      extern: metrics.extern,
      abgeschlossen: metrics.abgeschlossen,
    },
    fuehrung: openItemsProgress(answers),
  };
}

/** „12 von 24 Bereichen begonnen, 0 abgeschlossen“ (Firmenkarte, Entwurfsblock). */
export function dashSummary(metrics: DashMetrics): string {
  return `${metrics.begonnen} von ${metrics.gesamt} Bereichen begonnen, ${metrics.abgeschlossen} abgeschlossen`;
}

export function dashLead(metrics: DashMetrics): string {
  return `${metrics.begonnen} von ${metrics.gesamt} Bereichen begonnen, ${metrics.angaben} Angaben erfasst. Alles, was Sie eingetragen haben, ist gespeichert.`;
}

function lastEditText(edit: DashLastEdit | null): string {
  return edit ? ` Zuletzt bearbeitet von ${edit.who}, ${edit.when} Uhr.` : "";
}

export type DashLatest = { modul: DashModul; edit: DashLastEdit };

/**
 * Zuletzt bearbeitetes Modul über alle Module: das Modul mit der jüngsten
 * Speicherung im Änderungsprotokoll (Vorbelegungen zählen nicht, siehe
 * lastEditsFromAudit). Nur Module mit eigenen Angaben oder externer Unterlage.
 * Ohne Protokoll: null.
 */
export function latestEditedModule(
  board: Dashboard,
  lastEdits?: ReadonlyMap<string, DashLastEdit> | null,
): DashLatest | null {
  if (!lastEdits) return null;
  let best: DashLatest | null = null;
  for (const modul of board.module) {
    const edit = lastEdits.get(modul.modul);
    if (!edit || !(modul.beantwortet > 0 || modul.kategorie === "extern")) continue;
    if (!best || edit.at > best.edit.at) best = { modul, edit };
  }
  return best;
}

/**
 * Nächster Schritt: Betriebs-Check offen → Betriebs-Check; sonst das zuletzt
 * bearbeitete Modul, wenn es noch offen ist; sonst erstes Modul mit Angaben,
 * das noch nicht abgeschlossen ist; sonst erstes Modul ohne Angaben.
 * „Zuletzt bearbeitet“ nennt immer die jüngste Speicherung über alle Module.
 */
export function dashNext(
  board: Dashboard,
  options: {
    betriebsCheckOffen: boolean;
    betriebsCheckHref: string;
    latest?: DashLatest | null;
    /** Link zur ersten offenen Frage eines Moduls. Ohne Angabe: Link der Modulzeile. */
    firstOpenHref?: (modulId: string) => string;
  },
): DashNext | null {
  if (options.betriebsCheckOffen) {
    return {
      title: "Betriebs-Check ausfüllen",
      text: "Mit dem Betriebs-Check werden die passenden Bereiche für Ihren Betrieb freigeschaltet.",
      href: options.betriebsCheckHref,
      action: "Weiter ausfüllen",
    };
  }
  const latest = options.latest ?? null;
  const latestOpen = latest && latest.modul.kategorie === "angaben" ? latest.modul : null;
  const started = latestOpen ?? board.module.find((item) => item.kategorie === "angaben");
  if (started) {
    const fehlen = Math.max(0, started.gesamt - started.beantwortet);
    const gezeigt = latest?.edit ?? started.lastEdit;
    return {
      title: `Modul ${started.nr} „${started.titel}“ weiter ausfüllen`,
      text: `Hier haben Sie bereits ${started.beantwortet} von ${started.gesamt} Fragen beantwortet, es ${fehlen === 1 ? "fehlt noch 1" : `fehlen noch ${fehlen}`}.${lastEditText(gezeigt)}`,
      href: latestOpen && options.firstOpenHref ? options.firstOpenHref(started.modul) : started.href,
      action: "Weiter ausfüllen",
    };
  }
  const open =
    board.module.find((item) => item.kategorie === "offen" && !item.nichtVorhanden && KERN_MODULE_IDS.has(item.modul)) ??
    board.module.find((item) => item.kategorie === "offen" && !item.nichtVorhanden);
  if (open) {
    return {
      title: `Modul ${open.nr} „${open.titel}“ beginnen`,
      text: "Hier liegen noch keine Angaben vor.",
      href: open.href,
      action: "Beginnen",
    };
  }
  return null;
}
