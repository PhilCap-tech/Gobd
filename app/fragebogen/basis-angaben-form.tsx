"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  BASIS_WEITER_BESTELLUNG,
  BASIS_WEITER_PAKETAUSWAHL,
  antwortenMitBasis,
  basisAusAntworten,
  readBasisEmail,
  writeBasisEmail,
  type BasisFelder,
} from "@/lib/basis-angaben";
import { readIntakeDraftEntry } from "@/lib/browser-storage-expiry";
import { guestLocalDraftKey } from "@/lib/guest-start";
import { MITARBEITENDE_OPTIONS, RECHTSFORMEN, TAETIGKEITEN } from "@/lib/intake-present";
import { BasisModulVorschau } from "@/components/basis-modul-vorschau";
import type { IntakeDraftSnapshot } from "@/lib/intake-draft-shared";
import type { IntakeAnswers } from "@/lib/types";

/**
 * Philip 17.12. 11:26: einzige Seite vor der Zahlung. Gast: nur im Browser (gobd-intake-draft:guest).
 * Angemeldet unbezahlt: Browser-Entwurf und Server-Entwurf des Kontos (PUT /api/intake/draft), damit die Paketseite die Firma liest.
 */
export function BasisAngabenForm({
  gast,
  draftKey,
  entityId,
  email: sessionEmail,
  initialAnswers,
  initialRevision,
  paketHref,
  paketGewaehlt,
  fallbackCompany,
  previewReadOnly = false,
}: {
  gast: boolean;
  draftKey: string;
  entityId: string;
  email: string;
  initialAnswers: IntakeAnswers | null;
  initialRevision: number;
  paketHref: string;
  paketGewaehlt: boolean;
  fallbackCompany: string;
  /** Nur-Lese-Vorschau: kein PUT, Angaben bleiben im Browser. */
  previewReadOnly?: boolean;
}) {
  const [felder, setFelder] = useState<BasisFelder>(() => ({
    ...basisAusAntworten(initialAnswers, fallbackCompany),
    email: sessionEmail,
  }));
  const [answers, setAnswers] = useState<IntakeAnswers | null>(initialAnswers);
  const [revision, setRevision] = useState(initialRevision);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const localKey = gast ? guestLocalDraftKey() : `gobd-intake-draft:${draftKey}`;

  useEffect(() => {
    let stored: IntakeDraftSnapshot | null = null;
    try {
      const raw = readIntakeDraftEntry(window.localStorage, localKey, Date.now());
      stored = raw ? (JSON.parse(raw) as IntakeDraftSnapshot) : null;
    } catch {
      stored = null;
    }
    const basisEmail = readBasisEmail(window.localStorage, Date.now());
    // Gast: der Browser-Entwurf ist der einzige Stand. Angemeldet: Browser-Stand nur, wenn er neuer ist als der Server.
    const useLocal = Boolean(stored?.answers) && (gast || (stored?.revision ?? 0) > initialRevision);
    if (useLocal && stored) {
      setAnswers(stored.answers);
      setRevision(Math.max(initialRevision, stored.revision ?? 0));
    }
    setFelder((current) => ({
      ...current,
      ...(useLocal && stored ? basisAusAntworten(stored.answers, fallbackCompany) : {}),
      email: basisEmail || current.email,
    }));
  }, [gast, localKey, initialRevision, fallbackCompany]);

  const set = <K extends keyof BasisFelder>(key: K, value: BasisFelder[K]) =>
    setFelder((current) => ({ ...current, [key]: value }));

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (felder.branchen.length === 0) {
      setError("Bitte wählen Sie mindestens eine Tätigkeit.");
      return;
    }
    const next = antwortenMitBasis(answers, felder);
    const nextRevision = revision + 1;
    const snapshot: IntakeDraftSnapshot = {
      answers: next,
      step: 0,
      stepId: "step-M01",
      savedAt: new Date().toISOString(),
      revision: nextRevision,
    };
    try {
      window.localStorage.setItem(localKey, JSON.stringify(snapshot));
    } catch {
      /* Speicher gesperrt */
    }
    writeBasisEmail(window.localStorage, felder.email, Date.now());
    if (gast || previewReadOnly) {
      // Gast und Nur-Lese-Vorschau: nichts an den Server.
      const target = new URLSearchParams({ draftKey });
      if (!gast && entityId.trim()) target.set("entity_id", entityId.trim());
      window.location.assign(gast ? paketHref : `${paketHref}${paketHref.includes("?") ? "&" : "?"}${target.toString()}`);
      return;
    }
    setPending(true);
    try {
      const response = await fetch("/api/intake/draft", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          draftKey,
          entityId,
          modus: "gesamt",
          step: 0,
          stepId: "step-M01",
          answers: next,
          revision: nextRevision,
        }),
      });
      if (!response.ok) throw new Error("draft save " + response.status);
      const target = new URLSearchParams({ draftKey });
      if (entityId.trim()) target.set("entity_id", entityId.trim());
      window.location.assign(`${paketHref}${paketHref.includes("?") ? "&" : "?"}${target.toString()}`);
    } catch {
      setError("Ihre Angaben konnten gerade nicht gespeichert werden. Bitte versuchen Sie es noch einmal.");
      setPending(false);
    }
  }

  return (
    <form className="card basis-angaben" onSubmit={onSubmit}>
      <div className="field">
        <label htmlFor="basis-company">Firmenname</label>
        <input id="basis-company" autoComplete="organization" value={felder.company} onChange={(e) => set("company", e.target.value)} required />
      </div>
      <div className="field">
        <label htmlFor="basis-rechtsform">Rechtsform</label>
        <select id="basis-rechtsform" value={felder.rechtsform} onChange={(e) => set("rechtsform", e.target.value)} required>
          <option value="">Bitte wählen</option>
          {RECHTSFORMEN.map((option) => (
            <option key={option} value={option}>{option}</option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="basis-street">Straße und Hausnummer</label>
        <input id="basis-street" autoComplete="address-line1" value={felder.street} onChange={(e) => set("street", e.target.value)} required />
      </div>
      <div className="field">
        <label htmlFor="basis-zip">PLZ</label>
        <input id="basis-zip" autoComplete="postal-code" inputMode="numeric" value={felder.zip} onChange={(e) => set("zip", e.target.value)} required />
      </div>
      <div className="field">
        <label htmlFor="basis-city">Ort</label>
        <input id="basis-city" autoComplete="address-level2" value={felder.city} onChange={(e) => set("city", e.target.value)} required />
      </div>
      <fieldset className="field">
        <legend>Branche (Tätigkeiten)</legend>
        {TAETIGKEITEN.map((option) => (
          <label className="check" key={option}>
            <input
              type="checkbox"
              checked={felder.branchen.includes(option)}
              onChange={(e) =>
                set("branchen", e.target.checked ? [...felder.branchen, option] : felder.branchen.filter((item) => item !== option))
              }
            />
            <span>{option}</span>
          </label>
        ))}
        {felder.branchen.includes("Sonstiges") ? (
          <>
            <label htmlFor="basis-branche-frei">Welche sonstige Tätigkeit?</label>
            <input id="basis-branche-frei" value={felder.branchenFreitext} onChange={(e) => set("branchenFreitext", e.target.value)} />
          </>
        ) : null}
      </fieldset>
      <div className="field">
        <label htmlFor="basis-mitarbeitende">Größe (Mitarbeitende)</label>
        <select id="basis-mitarbeitende" value={felder.mitarbeitende} onChange={(e) => set("mitarbeitende", e.target.value)}>
          <option value="">Bitte wählen</option>
          {MITARBEITENDE_OPTIONS.map((option) => (
            <option key={option} value={option}>{option}</option>
          ))}
        </select>
      </div>
      <BasisModulVorschau
        rechtsform={felder.rechtsform}
        branchen={felder.branchen}
        mitarbeitende={felder.mitarbeitende}
      />
      <div className="field">
        <label htmlFor="basis-email">E-Mail-Adresse der Person, die anlegt</label>
        <input id="basis-email" type="email" autoComplete="email" value={felder.email} onChange={(e) => set("email", e.target.value)} required />
      </div>
      {error ? <p className="error" role="alert">{error}</p> : null}
      <button className="btn" type="submit" disabled={pending}>
        {pending ? "Bitte warten…" : paketGewaehlt ? BASIS_WEITER_BESTELLUNG : BASIS_WEITER_PAKETAUSWAHL}
      </button>
    </form>
  );
}
