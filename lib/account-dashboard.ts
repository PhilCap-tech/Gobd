/**
 * Konto-Übersicht (Design A, 13.12.2026): Stand der 24 Bereiche einer Firma.
 * Reine Logik ohne Store, Stripe oder Mail. Eine Quelle für alle Zahlen:
 * `modulFortschritt` (Fragen je Modul, wie in der Modul-Übersicht). Kopfzahlen,
 * Teil-Zähler, Filter-Zähler und Modulzeilen lesen dieselben Werte.
 */
import type { AuditEvent } from "@/lib/audit-log";
import { formatAuditWhen } from "@/lib/audit-log";
import { MODULE, TEIL_KURZ, TEIL_TITEL } from "@/lib/module/katalog";
import { effectiveModulStatus, modulFortschritt } from "@/lib/module/status";
import type { ModulTeil } from "@/lib/module/typen";
import { moduleIdList } from "@/lib/memberships";
import type { IntakeAnswers } from "@/lib/types";
import { offeneVorschlaegeAnzahl } from "@/lib/vorschlag-status";

import { type DashFilter, type DashKategorie } from "@/lib/account-dashboard-filter";

export * from "@/lib/account-dashboard-filter";

export type DashLastEdit = { who: string; when: string };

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
      if (!out.has(id)) out.set(id, { who: event.actorEmail.trim(), when });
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

export function buildDashboard(
  answers: IntakeAnswers,
  options: { hrefFor: (modulId: string) => string; lastEdits?: ReadonlyMap<string, DashLastEdit> | null },
): Dashboard {
  const rows: DashModul[] = MODULE.map((modul) => {
    const { beantwortet, gesamt } = modulFortschritt(answers, modul.id);
    const eintrag = effectiveModulStatus(answers, modul.id);
    const extern = eintrag.status === "extern";
    const stored = answers.module?.status?.[modul.id];
    const externRef = extern ? (stored?.ref || stored?.uploadName || "").trim() : "";
    const kategorie = dashKategorie({ beantwortet, gesamt, extern });
    const fortschritt = extern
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

/**
 * Nächster Schritt: Betriebs-Check offen → Betriebs-Check; sonst erstes Modul mit
 * Angaben, das noch nicht abgeschlossen ist; sonst erstes Modul ohne Angaben.
 */
export function dashNext(
  board: Dashboard,
  options: { betriebsCheckOffen: boolean; betriebsCheckHref: string },
): DashNext | null {
  if (options.betriebsCheckOffen) {
    return {
      title: "Betriebs-Check ausfüllen",
      text: "Mit dem Betriebs-Check werden die passenden Bereiche für Ihren Betrieb freigeschaltet.",
      href: options.betriebsCheckHref,
      action: "Weiter ausfüllen",
    };
  }
  const started = board.module.find((item) => item.kategorie === "angaben");
  if (started) {
    const fehlen = Math.max(0, started.gesamt - started.beantwortet);
    return {
      title: `Modul ${started.nr} „${started.titel}“ weiter ausfüllen`,
      text: `Hier haben Sie bereits ${started.beantwortet} von ${started.gesamt} Fragen beantwortet, es ${fehlen === 1 ? "fehlt noch 1" : `fehlen noch ${fehlen}`}.${lastEditText(started.lastEdit)}`,
      href: started.href,
      action: "Weiter ausfüllen",
    };
  }
  const open = board.module.find((item) => item.kategorie === "offen" && !item.nichtVorhanden);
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
