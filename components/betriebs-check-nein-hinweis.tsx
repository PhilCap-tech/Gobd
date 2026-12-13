"use client";

import { setCheckAntwort } from "@/lib/module/status";
import type { CheckKey } from "@/lib/module/typen";
import type { IntakeAnswers } from "@/lib/types";

export function BetriebsCheckNeinHinweis({
  answers,
  keys,
  onChange,
}: {
  answers: IntakeAnswers;
  keys: readonly CheckKey[];
  onChange: (next: IntakeAnswers) => void;
}) {
  if (!keys.length) return null;
  return (
    <div className="banner warn betriebs-check-nein" role="status" data-betriebs-check-nein={keys.join(",")}>
      <p className="prose">Sie haben im Betriebs-Check „Nein“ angegeben.</p>
      <div className="actions">
        <button
          type="button"
          className="btn"
          data-betriebs-check-aendern
          onClick={() => {
            // Nur dieser Klick ändert die Antwort: „Nein“ wird zu „Ja“, die Fragen erscheinen.
            let next = answers;
            for (const key of keys) next = setCheckAntwort(next, key, "ja");
            onChange(next);
          }}
        >
          Antwort ändern
        </button>
      </div>
    </div>
  );
}
