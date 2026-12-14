/**
 * „Nicht relevant“ je Modul (Philip 14.12.2026): Aktion in der Modulübersicht
 * des Dashboards, mit Pflichtgrund (1–200 Zeichen) und „Rückgängig“.
 *
 * Prüfer-Funde vom 14.12.2026 (code-fachpruefung.md):
 * - F-F1 Die Begründung bleibt im PDF-Kapitel stehen (gesamt-document.ts schützt das Kapitel).
 * - F-F2 Sperre statt Widerspruch: siehe nichtRelevantSperre in status.ts.
 * - F-F3 Grund ist Pflicht, Warnung bei vorhandenen Angaben (Komponente).
 * - F-F5 Reinigung entfernt nur Zeichen mit Bedeutung in Markdown; „<“, „>“ und „_“ bleiben.
 *   Das PDF kennt nur `**`, `*…*` und Links, die Oberfläche escaped Text (React).
 * - F-F6 m02, m03, m04, m07 bleiben abwählbar, aber nur mit Grund.
 *
 * Gespeichert wird im bestehenden Modulstatus des Entwurfs
 * (answers.module.status[modulId] = { status: "nicht_relevant", reason?, vorher? }).
 * Kein neuer Speicher, keine Migration: bestehende Entwürfe tragen diesen Wert nie
 * von selbst, nur die Aktion setzt ihn.
 *
 * Grundmodule sind nicht abwählbar: alle Module vom Typ „kern“ (m01, m09, m15–m24).
 * Der Katalog führt sie als „immer aktiv“, die Statusableitung setzt sie immer auf
 * „tool“, und die Freigabe für Mitwirkende behält sie immer. Der Generator braucht
 * m01 (Unternehmen, Beginn, Zuständigkeiten im Kopf und in Kapitel 1), m09
 * (Buchführung/Kanzlei) und m24 (Anlagenliste in Anhang B); m15–m23 beschreiben die
 * Rahmenkapitel (Teil 3/4), die jede Verfahrensdokumentation enthält.
 */
import { MODULE, modulById } from "@/lib/module/katalog";
import { effectiveModulStatus, modulZustand, nichtRelevantSperre, setModulEintrag } from "@/lib/module/status";
import type { ModulEintrag } from "@/lib/module/typen";
import type { IntakeAnswers } from "@/lib/types";

export const NICHT_RELEVANT_SATZ = "Dieser Bereich ist für das Unternehmen nicht einschlägig.";
export const NICHT_RELEVANT_LABEL = "Nicht relevant";
export const NICHT_RELEVANT_RUECKGAENGIG = "Rückgängig";
export const NICHT_RELEVANT_GRUND_LABEL = "Grund (erforderlich, höchstens 200 Zeichen)";
export const NICHT_RELEVANT_GRUND_FEHLT = "Bitte nennen Sie einen kurzen Grund (1 bis 200 Zeichen).";
export const NICHT_RELEVANT_SPERRE_CHECK =
  "Im Betriebs-Check ist dieser Bereich als zutreffend angegeben. Bitte passen Sie die Angabe dort an.";
export const NICHT_RELEVANT_SPERRE_STAMMDATEN =
  "In den Stammdaten ist für diesen Bereich ein System eingetragen. Bitte passen Sie die Angabe dort an.";
export const NICHT_RELEVANT_WARNUNG_ANGABEN =
  "In diesem Modul sind bereits Angaben vorhanden. Wenn Sie es als nicht relevant markieren, erscheinen diese Angaben nicht in der Dokumentation. Die Angaben bleiben gespeichert und sind über Rückgängig wieder verfügbar.";
export const NICHT_RELEVANT_BESTAETIGEN = "Trotzdem als nicht relevant markieren";
export const NICHT_RELEVANT_VORSCHAU = "In der Vorschau nicht verfügbar.";
export const NICHT_RELEVANT_GRUNDMODUL = "Dieses Modul gehört zur Grundlage jeder Verfahrensdokumentation und kann nicht als nicht relevant markiert werden.";
export const NICHT_RELEVANT_GRUND_MAX = 200;

export const GRUNDMODULE: readonly string[] = MODULE.filter((modul) => modul.typ === "kern").map((modul) => modul.id);

export function istGrundmodul(modulId: string): boolean {
  return GRUNDMODULE.includes(modulId);
}

export function nichtRelevantAbwaehlbar(modulId: string): boolean {
  return Boolean(modulById(modulId)) && !istGrundmodul(modulId);
}

/**
 * Kurzgrund bereinigen: Steuerzeichen und Markdown-/HTML-Sonderzeichen raus,
 * Leerraum zusammenfassen, höchstens 200 Zeichen.
 */
export function bereinigeGrund(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const text = raw
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, " ")
    .replace(/[{}\[\]|*#`\\~^]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return Array.from(text).slice(0, NICHT_RELEVANT_GRUND_MAX).join("").trim();
}

export function istNichtRelevant(answers: IntakeAnswers, modulId: string): boolean {
  return effectiveModulStatus(answers, modulId).status === "nicht_relevant";
}

/** Setzen (Grund bereits geprüft). Der bisherige ausdrückliche Eintrag bleibt in „vorher“ für „Rückgängig“. */
export function setzeNichtRelevant(answers: IntakeAnswers, modulId: string, grund: unknown): IntakeAnswers {
  const stored = modulZustand(answers).status[modulId];
  const vorher = stored?.status === "nicht_relevant" ? stored.vorher : stored;
  const reason = bereinigeGrund(grund);
  const eintrag: ModulEintrag = {
    status: "nicht_relevant",
    ...(reason ? { reason } : {}),
    ...(vorher ? { vorher: ohneVorher(vorher) } : {}),
  };
  return setModulEintrag(answers, modulId, eintrag);
}

/** Rückgängig: der Eintrag davor kommt zurück, ohne ihn gilt wieder der abgeleitete Status. */
export function nimmNichtRelevantZurueck(answers: IntakeAnswers, modulId: string): IntakeAnswers {
  const stored = modulZustand(answers).status[modulId];
  if (stored?.status !== "nicht_relevant") return answers;
  return setModulEintrag(answers, modulId, stored.vorher ? ohneVorher(stored.vorher) : null);
}

function ohneVorher(eintrag: ModulEintrag | Omit<ModulEintrag, "vorher">): Omit<ModulEintrag, "vorher"> {
  const copy = { ...eintrag } as ModulEintrag;
  delete copy.vorher;
  return copy;
}

/** Grundmodule mit „nicht_relevant“ im Entwurf (Server lehnt so einen PUT mit 400 ab). */
export function grundmoduleNichtRelevant(answers: IntakeAnswers | null | undefined): string[] {
  const status = answers?.module?.status;
  if (!status || typeof status !== "object") return [];
  return Object.entries(status)
    .filter(([id, entry]) => istGrundmodul(id) && (entry as { status?: string } | undefined)?.status === "nicht_relevant")
    .map(([id]) => id)
    .sort();
}

/** Kurzgründe aller „nicht_relevant“-Einträge serverseitig bereinigen (vor dem Speichern). */
export function bereinigeNichtRelevant(answers: IntakeAnswers): IntakeAnswers {
  const status = answers.module?.status;
  if (!answers.module || !status || typeof status !== "object") return answers;
  let changed = false;
  const next: Record<string, ModulEintrag> = { ...status };
  for (const [id, entry] of Object.entries(status)) {
    if (!entry || entry.status !== "nicht_relevant") continue;
    const reason = bereinigeGrund(entry.reason);
    const clean: ModulEintrag = { status: "nicht_relevant", ...(reason ? { reason } : {}) };
    if (entry.vorher && typeof entry.vorher === "object" && entry.vorher.status !== "nicht_relevant") {
      clean.vorher = ohneVorher(entry.vorher);
    }
    if (JSON.stringify(clean) !== JSON.stringify(entry)) changed = true;
    next[id] = clean;
  }
  return changed ? { ...answers, module: { ...answers.module, status: next } } : answers;
}

/**
 * Für den Vergleich bei Mitwirkenden: ein „nicht_relevant“-Eintrag eines
 * zugewiesenen Moduls zählt wie sein Eintrag davor. So bleibt Setzen und
 * Zurücknehmen erlaubt, jede andere Statusänderung nicht.
 */
export function statusOhneNichtRelevant(
  status: Record<string, ModulEintrag> | undefined,
  allowed: ReadonlySet<string>,
): Record<string, ModulEintrag> {
  const out: Record<string, ModulEintrag> = {};
  for (const [id, entry] of Object.entries(status ?? {})) {
    if (entry?.status === "nicht_relevant" && allowed.has(id) && nichtRelevantAbwaehlbar(id)) {
      if (entry.vorher) out[id] = ohneVorher(entry.vorher) as ModulEintrag;
      continue;
    }
    out[id] = entry;
  }
  return out;
}

/** Hinweistext, wenn „Nicht relevant“ für das Modul gesperrt ist, sonst leer. */
export function nichtRelevantSperreText(answers: IntakeAnswers, modulId: string): string {
  const sperre = nichtRelevantSperre(modulZustand(answers), modulId);
  return sperre === "check" ? NICHT_RELEVANT_SPERRE_CHECK : sperre === "stammdaten" ? NICHT_RELEVANT_SPERRE_STAMMDATEN : "";
}

/**
 * Serverseitige Prüfung für neu gesetzte oder geänderte „Nicht relevant“-Einträge
 * (Entwurf-PUT, Mitwirkende, modul-relevanz): Grundmodul, Pflichtgrund, Sperre.
 * Unveränderte ältere Einträge blockieren das Speichern nicht.
 */
export function nichtRelevantFehler(before: IntakeAnswers | null | undefined, after: IntakeAnswers): string {
  const status = after.module?.status;
  if (!status || typeof status !== "object") return "";
  const alt = before?.module?.status ?? {};
  for (const [id, entry] of Object.entries(status)) {
    if (!entry || entry.status !== "nicht_relevant") continue;
    if (alt[id] && JSON.stringify(alt[id]) === JSON.stringify(entry)) continue;
    if (!nichtRelevantAbwaehlbar(id)) return NICHT_RELEVANT_GRUNDMODUL;
    if (!bereinigeGrund(entry.reason)) return NICHT_RELEVANT_GRUND_FEHLT;
    const sperre = nichtRelevantSperreText(after, id);
    if (sperre) return sperre;
  }
  return "";
}

/** Kapiteltext im PDF: genau der neutrale Satz, dazu „Begründung: …“, falls angegeben. */
export function nichtRelevantKapitelZeilen(eintrag: Pick<ModulEintrag, "reason">): string[] {
  const reason = bereinigeGrund(eintrag.reason);
  return reason ? [NICHT_RELEVANT_SATZ, "", `Begründung: ${reason}`] : [NICHT_RELEVANT_SATZ];
}
