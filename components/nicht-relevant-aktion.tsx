"use client";

import { useState } from "react";
import {
  NICHT_RELEVANT_BESTAETIGEN,
  NICHT_RELEVANT_GRUND_FEHLT,
  NICHT_RELEVANT_GRUND_LABEL,
  NICHT_RELEVANT_GRUND_MAX,
  NICHT_RELEVANT_LABEL,
  NICHT_RELEVANT_RUECKGAENGIG,
  NICHT_RELEVANT_VORSCHAU,
  NICHT_RELEVANT_WARNUNG_ANGABEN,
} from "@/lib/module/nicht-relevant";

/**
 * Aktion „Nicht relevant“ / „Rückgängig“ in einer Modulzeile der Übersicht.
 * Speichert über POST /api/intake/modul-relevanz. In der Vorschau deaktiviert.
 */
export function NichtRelevantAktion({
  draftKey,
  entityId,
  modulId,
  gesetzt,
  grund,
  abwaehlbar,
  sperre = "",
  sperreLink = null,
  aufgehoben = "",
  grundFehlt = false,
  hatAngaben = false,
  previewReadOnly,
}: {
  draftKey: string;
  entityId: string;
  modulId: string;
  gesetzt: boolean;
  grund: string;
  abwaehlbar: boolean;
  /** Hinweis, wenn „Nicht relevant“ gesperrt ist (Betriebs-Check oder Stammdaten bejahen den Bereich). */
  sperre?: string;
  /** Link zur Angabe, die „Nicht relevant“ sperrt. */
  sperreLink?: { href: string; text: string } | null;
  /** Hinweis, wenn eine gespeicherte Markierung „Nicht relevant“ wegen späterer Angaben nicht mehr gilt. */
  aufgehoben?: string;
  /** Alteintrag „Nicht relevant“ ohne Grund: Begründung ergänzen oder Rückgängig. */
  grundFehlt?: boolean;
  /** Das Modul hat schon Angaben: Warnung vor dem Setzen. */
  hatAngaben?: boolean;
  previewReadOnly: boolean;
}) {
  const [open, setOpen] = useState(grundFehlt);
  const [text, setText] = useState(grund);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(gesetzt);
  const [shownGrund, setShownGrund] = useState(grund);

  if (!abwaehlbar && !done) return null;

  async function run(aktion: "setzen" | "zuruecknehmen", grundWert?: string) {
    if (previewReadOnly || pending) return;
    if (aktion === "setzen" && !(grundWert ?? "").trim()) {
      setError(NICHT_RELEVANT_GRUND_FEHLT);
      return;
    }
    setError("");
    setPending(true);
    try {
      const response = await fetch("/api/intake/modul-relevanz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          draftKey,
          entityId,
          modulId,
          aktion,
          ...(aktion === "setzen" ? { grund: grundWert ?? "" } : {}),
        }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; status?: { reason?: string } | null };
      if (!response.ok) {
        setError(data.error?.trim() || "Die Aktion konnte nicht gespeichert werden.");
        return;
      }
      if (aktion === "setzen") {
        setDone(true);
        setShownGrund(typeof data.status?.reason === "string" ? data.status.reason : "");
        setOpen(false);
      } else {
        setDone(false);
        setShownGrund("");
        setText("");
      }
      window.location.reload();
    } catch {
      setError("Die Verbindung ist abgebrochen. Bitte versuchen Sie es erneut.");
    } finally {
      setPending(false);
    }
  }

  if (previewReadOnly && !(sperre && !done)) {
    return (
      <div className="dash-nr-act" data-nicht-relevant="vorschau">
        <button type="button" className="btn ghost btn-sm" disabled>
          {done ? NICHT_RELEVANT_RUECKGAENGIG : NICHT_RELEVANT_LABEL}
        </button>
        <span className="hint dash-small">{NICHT_RELEVANT_VORSCHAU}</span>
      </div>
    );
  }

  if (done) {
    return (
      <div className="dash-nr-act" data-nicht-relevant="gesetzt">
        {shownGrund ? <span className="hint dash-small">Begründung: {shownGrund}</span> : null}
        <button
          type="button"
          className="btn ghost btn-sm"
          disabled={pending}
          data-nicht-relevant-rueckgaengig
          onClick={() => void run("zuruecknehmen")}
        >
          {pending ? "Bitte warten…" : NICHT_RELEVANT_RUECKGAENGIG}
        </button>
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  if (sperre) {
    return (
      <div className="dash-nr-act" data-nicht-relevant="gesperrt">
        {aufgehoben ? (
          <span className="hint dash-small" data-nicht-relevant-aufgehoben>
            {aufgehoben}
          </span>
        ) : (
          <span className="hint dash-small">{sperre}</span>
        )}
        {sperreLink ? (
          <a className="btn ghost btn-sm" href={sperreLink.href} data-nicht-relevant-sperre-link>
            {sperreLink.text}
          </a>
        ) : null}
      </div>
    );
  }

  return (
    <div className="dash-nr-act" data-nicht-relevant={grundFehlt ? "grund-fehlt" : "offen"}>
      {open ? (
        <div className="dash-nr-form">
          {grundFehlt ? (
            <p className="hint dash-small" role="note" data-nicht-relevant-grund-fehlt>
              Dieser Bereich ist als „Nicht relevant“ markiert, aber ohne Grund. Bitte ergänzen Sie die Begründung.
            </p>
          ) : null}
          {hatAngaben ? (
            <p className="hint dash-small" role="note" data-nicht-relevant-warnung>
              {NICHT_RELEVANT_WARNUNG_ANGABEN}
            </p>
          ) : null}
          <label className="hint dash-small" htmlFor={"nr-grund-" + modulId}>
            {NICHT_RELEVANT_GRUND_LABEL}
          </label>
          <input
            id={"nr-grund-" + modulId}
            type="text"
            maxLength={NICHT_RELEVANT_GRUND_MAX}
            required
            value={text}
            onChange={(event) => setText(event.target.value)}
            disabled={pending}
            aria-describedby={"nr-zaehler-" + modulId}
          />
          <span className="hint dash-small" id={"nr-zaehler-" + modulId} data-nicht-relevant-zaehler aria-live="polite">
            {text.length}/{NICHT_RELEVANT_GRUND_MAX} Zeichen
            {text.length >= NICHT_RELEVANT_GRUND_MAX ? ". Mehr Zeichen sind nicht möglich, bitte kürzen Sie bei Bedarf." : ""}
          </span>
          <div className="actions" style={{ marginTop: 6 }}>
            <button
              type="button"
              className="btn btn-sm"
              disabled={pending || !text.trim()}
              data-nicht-relevant-setzen
              onClick={() => void run("setzen", text)}
            >
              {pending
                ? "Bitte warten…"
                : grundFehlt
                  ? "Begründung speichern"
                  : hatAngaben
                    ? NICHT_RELEVANT_BESTAETIGEN
                    : NICHT_RELEVANT_LABEL}
            </button>
            {grundFehlt ? (
              <button
                type="button"
                className="btn ghost btn-sm"
                disabled={pending}
                data-nicht-relevant-rueckgaengig
                onClick={() => void run("zuruecknehmen")}
              >
                {NICHT_RELEVANT_RUECKGAENGIG}
              </button>
            ) : (
              <button type="button" className="btn ghost btn-sm" disabled={pending} onClick={() => setOpen(false)}>
                Abbrechen
              </button>
            )}
          </div>
        </div>
      ) : (
        <button type="button" className="btn ghost btn-sm" data-nicht-relevant-oeffnen onClick={() => setOpen(true)}>
          {NICHT_RELEVANT_LABEL}
        </button>
      )}
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
