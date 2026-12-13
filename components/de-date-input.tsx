"use client";

import { useEffect, useRef, useState } from "react";
import { DE_DATE_ERROR, DE_DATE_PLACEHOLDER, deToIso, isoToDe } from "@/lib/de-date";

/**
 * Datumsfeld im deutschen Format TT.MM.JJJJ, unabhängig von der Browsersprache.
 * `value` und `onChange` arbeiten mit ISO (JJJJ-MM-TT) oder leer, wie das native
 * Datumsfeld. Unvollständige Eingaben werden erst bei Verlassen des Feldes geprüft.
 */
export function DeDateInput({
  id,
  value,
  onChange,
  invalid,
  describedBy,
  required,
}: {
  id?: string;
  value: string;
  onChange: (next: string) => void;
  invalid?: boolean;
  describedBy?: string;
  required?: boolean;
}) {
  const [text, setText] = useState(isoToDe(value));
  const [bad, setBad] = useState(false);
  const lastEmitted = useRef(value);
  const errorId = id ? `${id}-datumsformat` : undefined;

  // Wert von außen (z. B. „Übernehmen“) ersetzt die Anzeige; eigene Eingaben nicht.
  useEffect(() => {
    if (value !== lastEmitted.current) {
      lastEmitted.current = value;
      setText(isoToDe(value));
      setBad(false);
    }
  }, [value]);

  const emit = (next: string) => {
    lastEmitted.current = next;
    onChange(next);
  };

  return (
    <>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder={DE_DATE_PLACEHOLDER}
        maxLength={10}
        required={required}
        value={text}
        aria-invalid={invalid || bad || undefined}
        aria-describedby={[describedBy, bad ? errorId : ""].filter(Boolean).join(" ") || undefined}
        onChange={(event) => {
          const next = event.target.value;
          setText(next);
          const iso = deToIso(next);
          if (iso) {
            setBad(false);
            emit(iso);
          } else if (!next.trim()) {
            setBad(false);
            emit("");
          }
        }}
        onBlur={() => {
          if (text.trim() && !deToIso(text)) {
            setBad(true);
            emit("");
          }
        }}
      />
      {bad ? (
        <p id={errorId} className="error" role="alert">
          {DE_DATE_ERROR}
        </p>
      ) : null}
    </>
  );
}
