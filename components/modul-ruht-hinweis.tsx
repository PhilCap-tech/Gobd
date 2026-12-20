"use client";

import { setModulEintrag, modulZustand } from "@/lib/module/status";
import type { RuhenderModulStatus } from "@/lib/modul-sprung";
import type { IntakeAnswers } from "@/lib/types";

const TEXT: Record<RuhenderModulStatus, string> = {
  nicht_vorhanden:
    "Dieses Modul steht auf „nicht vorhanden“. Der Status bleibt, bis Sie ihn ändern. Wenn Sie das Modul beschreiben möchten, stellen Sie es auf „Im Tool beschreiben“. Ihre Begründung bleibt gespeichert.",
  extern:
    "Dieses Modul ist durch bestehende Dokumentation abgedeckt. Der Status bleibt, bis Sie ihn ändern. Wenn Sie das Modul beschreiben möchten, stellen Sie es auf „Im Tool beschreiben“. Verweis, Link und hochgeladene Datei bleiben gespeichert.",
  nicht_relevant:
    "Dieses Modul ist als „Nicht relevant“ markiert. Der Status bleibt, bis Sie ihn ändern. Wenn Sie das Modul beschreiben möchten, stellen Sie es auf „Im Tool beschreiben“. Ihre Begründung bleibt gespeichert.",
};

/**
 * Hinweis in einem Modul, dessen Status das Öffnen nicht ändert (lib/modul-sprung).
 * Nur der Klick auf „Im Tool beschreiben“ stellt den Status um.
 */
export function ModulRuhtHinweis({
  status,
  modulId,
  answers,
  onChange,
}: {
  status: RuhenderModulStatus | null;
  modulId: string;
  answers: IntakeAnswers;
  onChange: (next: IntakeAnswers) => void;
}) {
  if (!status) return null;
  return (
    <div className="banner warn modul-ruht" role="status" data-modul-ruht={status}>
      <p className="prose">{TEXT[status]}</p>
      <div className="actions">
        <button
          type="button"
          className="btn"
          data-modul-ruht-umstellen
          onClick={() => {
            const eintrag = modulZustand(answers).status[modulId];
            // „Nicht relevant“ trägt „vorher“ für Rückgängig; nach dem Umstellen gilt der neue Status.
            const { vorher: _vorher, ...rest } = eintrag ?? {};
            void _vorher;
            onChange(setModulEintrag(answers, modulId, { ...rest, status: "tool" }));
          }}
        >
          Im Tool beschreiben
        </button>
      </div>
    </div>
  );
}
