/**
 * „Nicht relevant“ je Modul (Philip 14.12.2026): Aktion in der Modulübersicht
 * des Dashboards, mit optionalem Kurzgrund und „Rückgängig“.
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
import { effectiveModulStatus, modulZustand, setModulEintrag } from "@/lib/module/status";
import type { ModulEintrag } from "@/lib/module/typen";
import type { IntakeAnswers } from "@/lib/types";

export const NICHT_RELEVANT_SATZ = "Dieser Bereich ist für das Unternehmen nicht einschlägig.";
export const NICHT_RELEVANT_LABEL = "Nicht relevant";
export const NICHT_RELEVANT_RUECKGAENGIG = "Rückgängig";
export const NICHT_RELEVANT_GRUND_LABEL = "Kurzgrund (optional)";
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
    .replace(/[<>{}\[\]|*_#`\\~^]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return Array.from(text).slice(0, NICHT_RELEVANT_GRUND_MAX).join("").trim();
}

export function istNichtRelevant(answers: IntakeAnswers, modulId: string): boolean {
  return effectiveModulStatus(answers, modulId).status === "nicht_relevant";
}

/** Setzen. Der bisherige ausdrückliche Eintrag bleibt in „vorher“ für „Rückgängig“. */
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

/** Kapiteltext im PDF: genau der neutrale Satz, dazu „Begründung: …“, falls angegeben. */
export function nichtRelevantKapitelZeilen(eintrag: Pick<ModulEintrag, "reason">): string[] {
  const reason = bereinigeGrund(eintrag.reason);
  return reason ? [NICHT_RELEVANT_SATZ, "", `Begründung: ${reason}`] : [NICHT_RELEVANT_SATZ];
}
